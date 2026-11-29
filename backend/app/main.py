from __future__ import annotations
from datetime import datetime, timezone, date, timedelta
from uuid import uuid4
import secrets, hashlib, smtplib, mimetypes, os
from email.message import EmailMessage
from collections import defaultdict
from pathlib import Path
import csv
import io

from fastapi import FastAPI, Depends, HTTPException, status, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc

from app.core.config import settings
from app.core.security import verify_password, create_access_token, hash_password
from app.core.deps import get_current_user, require_roles
from app.db.session import engine, get_db, SessionLocal
from app.db.base import Base
from app.models.entities import (
    Organization, SHGGroup, User, MemberProfile, ProductTemplate, Buyer, Order,
    ProductionTask, TaskEvent, InventoryItem, InventoryMovement, QCInspection,
    LedgerEntry, Settlement, SettlementLine, Approval, AuditEvent, AgentRun, SyncMutation, Invitation, StoredFile, OnboardingRequest,
)
from app.schemas.api import (
    LoginRequest, TokenResponse, MemberCreate, MemberUpdate, TemplateCreate,
    OrderCreate, CostingRequest, ProgressUpdate, InspectionCreate, InspectionReview,
    SettlementApproval, PaymentConfirmation, AgentRunRequest, VoiceCommandRequest,
    SyncMutationIn, InventoryMovementIn, BuyerCreate, MemberInvite, AcceptInvite, OnboardingRequestCreate,
)
from app.services.business import calculate_costing, generate_fair_allocation, calculate_rescue_plan, money_rupees
from app.services.audit import audit
from app.services.public_data import public_data_status, public_state_enterprises
from app.agents.workflows import run_workflow
from app.integrations.data_gov import fetch_nrlm_village_records
from app.integrations.bhashini import translate_text, BhashiniNotConfigured


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Order-to-earnings operating system for women-led SHG enterprises.",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Sangath-Workspace-Role", "X-Sangath-Demo-Role"],
)


def now_utc():
    return datetime.now(timezone.utc)


def as_utc(value: datetime | None) -> datetime | None:
    """Normalise SQL DateTime values; SQLite drops timezone info on read."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def group_scope(user: User, group_id: str | None = None):
    # Federation-wide access is deliberately not inferred from a role string.
    # Add an explicit organisation-to-group membership model before enabling it.
    if group_id and group_id != user.group_id:
        raise HTTPException(404, "Group not found")
    return user.group_id


def require_same_group(user: User, entity_group_id: str):
    if user.group_id != entity_group_id:
        raise HTTPException(404, "Record not found")


def model_dict_user(user: User):
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role,
            "preferred_language": user.preferred_language, "group_id": user.group_id, "demo_mode": settings.demo_mode}


def log_audit(db: Session, user: User, action: str, entity_type: str, entity_id: str, details: dict | None = None):
    audit(db, user, action, entity_type, entity_id, details)


def send_invitation_email(recipient: str, name: str, invite_url: str) -> None:
    required = [settings.smtp_host, settings.smtp_user, settings.smtp_password, settings.smtp_from]
    if not all(required):
        raise RuntimeError("SMTP_HOST, SMTP_USER, SMTP_PASSWORD and SMTP_FROM are required to deliver production invitations")
    message = EmailMessage()
    message["Subject"] = "You are invited to join Sangath"
    message["From"] = settings.smtp_from
    message["To"] = recipient
    message.set_content(
        f"Namaste {name},\n\nYou have been invited to join your group's Sangath workspace. "
        f"Use this secure, one-time link within 3 days to set your password:\n{invite_url}\n\n"
        "If you were not expecting this invitation, you can ignore this email.\n\nSangath Support"
    )
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
        server.starttls()
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(message)


def ensure_role_workspaces(db: Session, organization_id: str, group_id: str, *, public_preview: bool = False):
    """Ensure role identities exist inside the correct synthetic workspace."""
    buyer_name = "Sangath Sample Buyer" if public_preview else "Aarohan Retail"
    buyer_email = "buyer@preview.sangath.invalid" if public_preview else "buyer@aarohanretail.invalid"
    federation_email = "federation@preview.sangath.invalid" if public_preview else "federation@udaan.invalid"
    federation_name = "Sangath Sample Federation Coordinator" if public_preview else "Udaan Federation Coordinator"
    buyer = db.scalar(select(Buyer).where(Buyer.organization_id == organization_id, Buyer.name == buyer_name))
    if not buyer:
        buyer = Buyer(organization_id=organization_id, name=buyer_name, contact_name="Purchasing Desk",
                      email=buyer_email, verified=False)
        db.add(buyer)
        db.flush()
    else:
        buyer.email = buyer_email

    extra_accounts = [
        (buyer_email, buyer_name, "buyer", "en"),
        (federation_email, federation_name, "federation_admin", "hi"),
    ]
    for email, name, role, language in extra_accounts:
        account = db.scalar(select(User).where(User.email == email))
        if not account:
            db.add(User(organization_id=organization_id, group_id=group_id, email=email, full_name=name,
                        role=role, preferred_language=language, password_hash=hash_password(secrets.token_urlsafe(32))))
    db.commit()


def seed_demo_data(db: Session, *, public_preview: bool = False):
    """Seed synthetic workspace data. Public preview data uses its own tenant and identities."""
    leader_email = "leader@preview.sangath.invalid" if public_preview else "leader@sangath.demo"
    existing = db.scalar(select(User).where(User.email == leader_email))
    if existing:
        ensure_role_workspaces(db, existing.organization_id, existing.group_id, public_preview=public_preview)
        return
    org_name = "Sangath Public Preview Network" if public_preview else "Udaan Federation"
    group_name = "Sangath Sample Collective" if public_preview else "Udaan Mahila Self Help Group"
    village_name = "Sample Village" if public_preview else "Udaan Village"
    org = Organization(name=org_name, kind="federation", state="Uttar Pradesh", district="Barabanki")
    db.add(org)
    db.flush()
    group = SHGGroup(organization_id=org.id, name=group_name, village=village_name, block="Sample Block" if public_preview else "Udaan Block", district="Barabanki", state="Uttar Pradesh", member_count=12, approval_quorum=2)
    db.add(group)
    db.flush()
    users: list[User] = []
    identity_domain = "preview.sangath.invalid" if public_preview else "sangath.demo"
    buyer_email = "buyer@preview.sangath.invalid" if public_preview else "buyer@aarohanretail.invalid"
    federation_email = "federation@preview.sangath.invalid" if public_preview else "federation@udaan.invalid"
    demo_users = [
        (leader_email, "Uma Singh", "leader", "hi", secrets.token_urlsafe(32) if public_preview else "Leader@Sangath2026!"),
        (f"treasurer@{identity_domain}", "Group Treasurer", "treasurer", "hi", secrets.token_urlsafe(32) if public_preview else "Treasurer@2026!"),
        (f"member@{identity_domain}", "Sunita Devi", "member", "hi", secrets.token_urlsafe(32) if public_preview else "Member@Sangath2026!"),
        (f"inspector@{identity_domain}", "QC Inspector", "inspector", "hi", secrets.token_urlsafe(32) if public_preview else "Inspector@Sangath2026!"),
    ]
    for email, name, role, lang, password in demo_users:
        user = User(organization_id=org.id, group_id=group.id, email=email, full_name=name, role=role,
                    preferred_language=lang, password_hash=hash_password(password))
        db.add(user)
        db.flush()
        users.append(user)
    member_names = ["Sunita Devi", "Rekha Sharma", "Pooja Kumari", "Anjali Verma", "Meena Devi", "Kavita Singh", "Neha Kumari", "Sangeeta Devi", "Ritu Sharma", "Asha Devi", "Priya Kumari", "Geeta Yadav"]
    skill_sets = [
        ["stitching", "finishing"], ["cutting", "stitching"], ["finishing", "quality"], ["packing", "finishing"],
        ["stitching", "quality"], ["cutting", "packing"], ["stitching"], ["finishing", "packing"],
        ["cutting", "stitching"], ["packing"], ["stitching", "finishing"], ["cutting", "quality"],
    ]
    for index, name in enumerate(member_names):
        # Keep all 12 production participants as member-role accounts. Treasurer
        # and inspector are separate non-production roles with no member tasks.
        if name == users[2].full_name:
            user = users[2]
        else:
            email = f"member{index+1}@{identity_domain}"
            user = User(organization_id=org.id, group_id=group.id, email=email, full_name=name, role="member",
                        preferred_language=["hi", "kn", "en"][index % 3], password_hash=hash_password("Member@Sangath2026!"))
            db.add(user)
            db.flush()
        profile = MemberProfile(user_id=user.id, group_id=group.id, member_code=f"UDN-{index+1:03d}",
                                skills=skill_sets[index], skill_levels={s: 2 if s in skill_sets[index] else 1 for s in skill_sets[index]},
                                available_hours_per_day=4 + (index % 3), capacity_per_day=30 + (index % 5) * 5,
                                available_today=index != 11, preferred_work=skill_sets[index], verified_skills=skill_sets[index])
        db.add(profile)
    template = ProductTemplate(
        organization_id=org.id, name="Reusable Cotton Cloth Bag", category="textile", unit="bags", version=1,
        operations=[
            {"name": "cutting", "skill": "cutting", "rate_paise": 1000},
            {"name": "stitching", "skill": "stitching", "rate_paise": 2500},
            {"name": "finishing", "skill": "finishing", "rate_paise": 1000},
            {"name": "packing", "skill": "packing", "rate_paise": 500},
        ],
        materials=[{"name": "Cotton fabric", "quantity_per_unit": 0.35, "unit": "metre"}, {"name": "Thread", "quantity_per_unit": 0.02, "unit": "spool"}],
        qc_checks=[{"name": "Seam strength", "stage": "stitching"}, {"name": "Dimensions", "stage": "finishing"}, {"name": "Count and label", "stage": "packing"}],
        instructions={"hi": "बैग की सिलाई और हैंडल की जाँच करें।", "kn": "ಚೀಲದ ಹೊಲಿಗೆ ಮತ್ತು ಹಿಡಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.", "en": "Check seams and handles."},
    )
    pouch_template = ProductTemplate(organization_id=org.id, name="Embroidered Pouch", category="handicraft", unit="pieces", version=1,
                                     operations=[{"name": "cutting", "skill": "cutting", "rate_paise": 800}, {"name": "embroidery", "skill": "embroidery", "rate_paise": 3000}, {"name": "finishing", "skill": "finishing", "rate_paise": 1200}, {"name": "packing", "skill": "packing", "rate_paise": 400}],
                                     materials=[{"name": "Cotton base", "quantity_per_unit": 0.2, "unit": "metre"}],
                                     qc_checks=[{"name": "Pattern alignment", "stage": "embroidery"}, {"name": "Stitch finish", "stage": "finishing"}], instructions={})
    db.add_all([template, pouch_template])
    buyer_name = "Sangath Sample Buyer" if public_preview else "Aarohan Retail"
    federation_name = "Sangath Sample Federation Coordinator" if public_preview else "Udaan Federation Coordinator"
    buyer = Buyer(organization_id=org.id, name=buyer_name, contact_name="Purchasing Desk", email=buyer_email, verified=False)
    db.add(buyer)
    db.flush()
    db.add(User(organization_id=org.id, group_id=group.id, email=buyer_email, full_name=buyer_name, role="buyer", preferred_language="en", password_hash=hash_password(secrets.token_urlsafe(32))))
    db.add(User(organization_id=org.id, group_id=group.id, email=federation_email, full_name=federation_name, role="federation_admin", preferred_language="hi", password_hash=hash_password(secrets.token_urlsafe(32))))
    order = Order(organization_id=org.id, group_id=group.id, buyer_id=buyer.id, template_id=template.id,
                  order_code="PREV-2401" if public_preview else "ORD-2401", product_name="Handmade cloth bags", category="textile", quantity=500, unit="bags",
                  deadline=datetime(2026, 12, 8, 18, 0, tzinfo=timezone.utc), status="in_production",
                  specifications={"material": "natural cotton", "print": "indigo", "dimensions": "buyer approved", "delivery_days": 10},
                  source="demo_seed", allocation_approved=True, created_by=users[0].id)
    db.add(order)
    db.flush()
    profiles = list(db.scalars(select(MemberProfile).where(MemberProfile.group_id == group.id)).all())
    profile_by_name = {db.get(User, p.user_id).full_name: p for p in profiles}
    stage_assignments = {
        "cutting": [("Rekha Sharma", 170, 160, 150), ("Kavita Singh", 165, 150, 140), ("Ritu Sharma", 165, 150, 140)],
        "stitching": [("Sunita Devi", 170, 145, 135), ("Meena Devi", 165, 145, 130), ("Neha Kumari", 165, 140, 125)],
        "finishing": [("Pooja Kumari", 170, 150, 140), ("Sangeeta Devi", 165, 150, 135), ("Priya Kumari", 165, 145, 130)],
        "packing": [("Anjali Verma", 170, 125, 120), ("Asha Devi", 165, 120, 115), ("Geeta Yadav", 165, 115, 105)],
    }
    stage_rates = {"cutting": 1000, "stitching": 2500, "finishing": 1000, "packing": 500}
    for operation, rows in stage_assignments.items():
        for member_name, planned, completed_qty, accepted_qty in rows:
            profile = profile_by_name[member_name]
            task = ProductionTask(organization_id=org.id, group_id=group.id, order_id=order.id, assigned_user_id=profile.user_id,
                                  operation=operation, planned_quantity=planned, completed_quantity=completed_qty,
                                  accepted_quantity=accepted_qty, rate_paise=stage_rates[operation],
                                  due_at=order.deadline, status="in_progress", approval_status="approved", member_accepted=True)
            db.add(task)
    inventory = [
        InventoryItem(organization_id=org.id, group_id=group.id, name="Cotton fabric", unit="metre", quantity_milli=450000, reorder_level_milli=100000, unit_cost_paise=8500),
        InventoryItem(organization_id=org.id, group_id=group.id, name="Thread", unit="spool", quantity_milli=80000, reorder_level_milli=20000, unit_cost_paise=2500),
        InventoryItem(organization_id=org.id, group_id=group.id, name="Printed labels", unit="pieces", quantity_milli=420000, reorder_level_milli=50000, unit_cost_paise=120),
    ]
    db.add_all(inventory)
    db.flush()
    for task in db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all():
        if task.accepted_quantity:
            amount = task.accepted_quantity * task.rate_paise
            db.add(LedgerEntry(organization_id=org.id, group_id=group.id, member_id=task.assigned_user_id, order_id=order.id,
                               task_id=task.id, entry_type="earned", amount_paise=amount,
                               description=f"Accepted {task.operation} work", source_ref=f"seed:{task.id}", created_by=users[0].id))
    # A second order is a draft to demonstrate the intake workflow.
    db.add(Order(organization_id=org.id, group_id=group.id, buyer_id=buyer.id, template_id=pouch_template.id,
                 order_code="PREV-2402" if public_preview else "ORD-2402", product_name="Embroidered pouches", category="handicraft", quantity=180, unit="pieces",
                 deadline=datetime(2026, 12, 16, 18, 0, tzinfo=timezone.utc), status="quoted",
                 specifications={"pattern": "floral", "lining": "cotton"}, source="demo_seed", created_by=users[0].id))
    db.commit()


@app.on_event("startup")
def startup():
    if settings.is_production:
        if settings.secret_key.startswith("CHANGE_ME") or len(settings.secret_key) < 32:
            raise RuntimeError("Production requires a unique SECRET_KEY of at least 32 characters")
        if settings.seed_demo or settings.demo_mode:
            raise RuntimeError("Production must run with SEED_DEMO=false and DEMO_MODE=false")
        if settings.database_url.startswith("sqlite"):
            raise RuntimeError("Production requires PostgreSQL; SQLite is supported only for local development")
        if not settings.langgraph_checkpoint_url:
            raise RuntimeError("Production requires LANGGRAPH_CHECKPOINT_URL for durable LangGraph state")
        # Production schema is managed exclusively through `alembic upgrade head`.
        # Optional public workspace data is a separate synthetic tenant; it never
        # enables DEMO_MODE or SEED_DEMO and is read-only without authentication.
        if settings.public_workspace_mode:
            with SessionLocal() as db:
                seed_demo_data(db, public_preview=True)
        return
    Base.metadata.create_all(bind=engine)
    if settings.seed_demo:
        with SessionLocal() as db:
            seed_demo_data(db)


@app.get("/health")
def health():
    return {"status": "ok", "service": "sangath-api", "environment": settings.environment,
            "time": now_utc().isoformat(), "demo_mode": settings.demo_mode,
            "seed_demo": settings.seed_demo, "public_workspace_mode": settings.public_workspace_mode}


@app.get(settings.api_v1_prefix + "/workspace/session")
@app.get(settings.api_v1_prefix + "/demo/session", include_in_schema=False)
def demo_session(role: str = Query(default="leader"), db: Session = Depends(get_db)):
    """Resolve a role inside the local demo tenant or isolated production public-preview tenant."""
    public_preview = settings.public_workspace_mode
    local_demo = settings.demo_mode and settings.environment.lower() == "development"
    if not (public_preview or local_demo):
        raise HTTPException(status_code=404, detail="Direct workspace entry is disabled")
    public_accounts = {
        "leader": "leader@preview.sangath.invalid",
        "treasurer": "treasurer@preview.sangath.invalid",
        "member": "member@preview.sangath.invalid",
        "inspector": "inspector@preview.sangath.invalid",
        "buyer": "buyer@preview.sangath.invalid",
        "federation": "federation@preview.sangath.invalid",
    }
    local_accounts = {
        "leader": "leader@sangath.demo",
        "treasurer": "treasurer@sangath.demo",
        "member": "member@sangath.demo",
        "inspector": "inspector@sangath.demo",
        "buyer": "buyer@aarohanretail.invalid",
        "federation": "federation@udaan.invalid",
    }
    demo_accounts = public_accounts if public_preview else local_accounts
    email = demo_accounts.get(role.strip().lower())
    if not email:
        raise HTTPException(status_code=400, detail="Unsupported workspace role")
    user = db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if not user:
        detail = (
            "Public sample workspace data is not initialised. Confirm database migrations completed before startup."
            if public_preview else
            "Workspace data is not initialised. Restart the local API with SEED_DEMO=true."
        )
        raise HTTPException(status_code=503, detail=detail)
    result = model_dict_user(user)
    if public_preview:
        result.update({"public_preview": True, "read_only": True, "workspace_label": "Sangath public workspace"})
    return result


@app.post(settings.api_v1_prefix + "/onboarding/requests", status_code=201)
def create_onboarding_request(payload: OnboardingRequestCreate, db: Session = Depends(get_db)):
    """Collect an account request; an authorised coordinator activates access later."""
    email = str(payload.email).lower()
    recent = db.scalar(select(OnboardingRequest).where(
        OnboardingRequest.email == email,
        OnboardingRequest.status == "pending",
        OnboardingRequest.created_at >= now_utc() - timedelta(hours=24),
    ))
    if recent:
        raise HTTPException(429, "An account request for this email is already awaiting review.")
    request = OnboardingRequest(
        full_name=payload.full_name.strip(), email=email, phone=payload.phone,
        requested_role=payload.requested_role, organization_name=payload.organization_name,
        group_name=payload.group_name, state=payload.state, district=payload.district,
        message=payload.message, status="pending",
    )
    db.add(request)
    db.commit()
    return {"id": request.id, "status": request.status,
            "message": "Your request has been received. A Sangath coordinator will contact you."}


@app.get(settings.api_v1_prefix + "/buyer/workspace")
def buyer_workspace(db: Session = Depends(get_db), user: User = Depends(require_roles("buyer"))):
    buyer = db.scalar(select(Buyer).where(Buyer.email == user.email))
    if not buyer:
        raise HTTPException(404, "Buyer workspace not found")
    orders = db.scalars(select(Order).where(Order.buyer_id == buyer.id).order_by(desc(Order.created_at))).all()
    rows = []
    active_count = 0
    delivered_count = 0
    total_units = 0
    for order in orders:
        tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
        stage_totals: dict[str, int] = defaultdict(int)
        for task in tasks:
            stage_totals[task.operation] += task.accepted_quantity
        completion = min(100, round(min(stage_totals.values()) / max(1, order.quantity) * 100)) if stage_totals else 0
        if order.status in ("accepted", "in_production", "quality_review", "ready_for_dispatch"):
            active_count += 1
        if order.status == "delivered":
            delivered_count += 1
        total_units += order.quantity
        rows.append({"id": order.id, "order_code": order.order_code, "product_name": order.product_name,
                     "category": order.category, "quantity": order.quantity, "unit": order.unit,
                     "deadline": order.deadline.isoformat() if order.deadline else None,
                     "status": order.status, "completion_pct": completion})
    return {"buyer": {"name": buyer.name, "verified": buyer.verified},
            "summary": {"orders": len(orders), "active_orders": active_count,
                        "delivered_orders": delivered_count, "units_ordered": total_units},
            "orders": rows}


@app.get(settings.api_v1_prefix + "/federation/workspace")
def federation_workspace(db: Session = Depends(get_db), user: User = Depends(require_roles("federation_admin"))):
    groups = db.scalars(select(SHGGroup).where(SHGGroup.organization_id == user.organization_id).order_by(SHGGroup.name)).all()
    rows = []
    totals = {"groups": len(groups), "members": 0, "orders": 0, "active_orders": 0, "units_ordered": 0}
    for group in groups:
        member_count = db.scalar(select(func.count(MemberProfile.id)).where(MemberProfile.group_id == group.id)) or 0
        orders = db.scalars(select(Order).where(Order.group_id == group.id)).all()
        active = sum(1 for order in orders if order.status in ("accepted", "in_production", "quality_review", "ready_for_dispatch"))
        units = sum(order.quantity for order in orders)
        rows.append({"id": group.id, "name": group.name, "village": group.village,
                     "district": group.district, "state": group.state,
                     "members": member_count, "orders": len(orders), "active_orders": active,
                     "units_ordered": units})
        totals["members"] += member_count
        totals["orders"] += len(orders)
        totals["active_orders"] += active
        totals["units_ordered"] += units
    return {"federation": "Udaan Federation", "summary": totals, "groups": rows,
            "scope": "Aggregated group-level information only"}


@app.get("/health/ready")
def health_ready(db: Session = Depends(get_db)):
    try:
        db.execute(select(1))
    except Exception as exc:
        raise HTTPException(503, f"Database readiness check failed: {type(exc).__name__}")
    return {"status": "ready", "database": "connected", "environment": settings.environment}


@app.post(settings.api_v1_prefix + "/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "Email or password is incorrect")
    token = create_access_token(user.id, user.role, user.group_id)
    return {"access_token": token, "user": model_dict_user(user)}


@app.get(settings.api_v1_prefix + "/auth/me")
def me(user: User = Depends(get_current_user)):
    return model_dict_user(user)


@app.get(settings.api_v1_prefix + "/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    group_id = group_scope(user)
    orders = db.scalars(select(Order).where(Order.group_id == group_id).order_by(desc(Order.created_at))).all()
    members = db.scalars(select(MemberProfile).where(MemberProfile.group_id == group_id)).all()
    active_orders = [o for o in orders if o.status in ("accepted", "in_production", "quality_review", "ready_for_dispatch", "delivered")]
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.group_id == group_id)).all()
    pending_payout = db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_paise), 0)).where(LedgerEntry.group_id == group_id, LedgerEntry.entry_type == "earned")) or 0
    paid = abs(db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_paise), 0)).where(LedgerEntry.group_id == group_id, LedgerEntry.entry_type == "payout")) or 0)
    progress_units = 0
    ordered = sum(o.quantity for o in active_orders)
    for active_order in active_orders:
        order_tasks = [t for t in tasks if t.order_id == active_order.id]
        template_for_order = db.get(ProductTemplate, active_order.template_id) if active_order.template_id else None
        operations = [str(op.get("name") or op.get("operation") or "") for op in (template_for_order.operations if template_for_order else [])]
        stage_ratios = []
        for operation in operations:
            stage_accepted = sum(t.accepted_quantity for t in order_tasks if t.operation == operation)
            stage_ratios.append(min(1.0, stage_accepted / max(1, active_order.quantity)))
        order_ratio = min(stage_ratios) if stage_ratios else min(1.0, sum(t.accepted_quantity for t in order_tasks) / max(1, active_order.quantity))
        progress_units += round(active_order.quantity * order_ratio)
    completed = progress_units
    at_risk = sum(1 for o in active_orders if o.deadline and (as_utc(o.deadline) - now_utc()).total_seconds() < 5 * 86400 and o.status not in ("ready_for_dispatch", "delivered"))
    return {
        "group": {"id": group_id, "name": db.get(SHGGroup, group_id).name if db.get(SHGGroup, group_id) else "SHG"},
        "metrics": {"active_orders": len(active_orders), "total_members": len(members), "available_today": sum(1 for m in members if m.available_today),
                    "accepted_units": completed, "ordered_units": ordered, "completion_pct": round(completed / max(1, ordered) * 100, 1),
                    "orders_at_risk": at_risk, "pending_earnings_paise": max(0, pending_payout - paid),
                    "pending_earnings_rupees": money_rupees(max(0, pending_payout - paid))},
        "orders": [{"id": o.id, "code": o.order_code, "product": o.product_name, "quantity": o.quantity, "status": o.status, "deadline": o.deadline.isoformat() if o.deadline else None} for o in orders[:6]],
        "tasks_at_risk": [{"id": t.id, "operation": t.operation, "planned": t.planned_quantity, "completed": t.completed_quantity, "member": db.get(User, t.assigned_user_id).full_name if db.get(User, t.assigned_user_id) else "Member"} for t in tasks if t.completed_quantity < t.planned_quantity][:5],
    }


@app.get(settings.api_v1_prefix + "/members")
def list_members(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    group_id = group_scope(user)
    rows = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == group_id).order_by(User.full_name)).all()
    return [{"id": u.id, "profile_id": p.id, "name": u.full_name, "email": u.email, "role": u.role, "member_code": p.member_code,
             "skills": p.skills, "skill_levels": p.skill_levels, "available_hours_per_day": p.available_hours_per_day,
             "capacity_per_day": p.capacity_per_day, "available_today": p.available_today, "preferred_language": u.preferred_language,
             "preferred_work": p.preferred_work} for p, u in rows]


@app.post(settings.api_v1_prefix + "/members")
def create_member(payload: MemberInvite, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    email = payload.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    raw_token = secrets.token_urlsafe(36)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    new_user = User(organization_id=user.organization_id, group_id=user.group_id, email=email, full_name=payload.full_name,
                    phone=payload.phone, preferred_language=payload.preferred_language, role="member",
                    password_hash=hash_password(secrets.token_urlsafe(32)))
    db.add(new_user)
    db.flush()
    profile = MemberProfile(user_id=new_user.id, group_id=user.group_id, member_code=payload.member_code or f"MEM-{uuid4().hex[:6].upper()}",
                            skills=payload.skills, capacity_per_day=payload.capacity_per_day, available_hours_per_day=payload.available_hours_per_day)
    db.add(profile)
    invitation = Invitation(organization_id=user.organization_id, group_id=user.group_id, user_id=new_user.id, email=email,
                            token_hash=token_hash, expires_at=now_utc() + timedelta(days=3))
    db.add(invitation)
    group = db.get(SHGGroup, user.group_id)
    if group:
        group.member_count += 1
    log_audit(db, user, "member.invited", "user", new_user.id, {"email": email})
    invite_url = f"{settings.frontend_url}/?invite={raw_token}"
    if settings.is_production:
        try:
            send_invitation_email(email, payload.full_name, invite_url)
        except Exception as exc:
            db.rollback()
            raise HTTPException(503, f"Invitation email could not be delivered: {type(exc).__name__}. Configure SMTP before inviting members.")
    db.commit()
    response = {"id": new_user.id, "profile_id": profile.id, "name": new_user.full_name, "member_code": profile.member_code,
                "invite_expires_at": invitation.expires_at.isoformat(), "delivery": "email" if settings.is_production else "development_link"}
    # Only local development receives the raw token. Production sends it through the configured mail transport.
    if not settings.is_production:
        response["invite_url"] = invite_url
        response["invite_token"] = raw_token
    return response


@app.post(settings.api_v1_prefix + "/auth/accept-invite")
def accept_invite(payload: AcceptInvite, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.token.encode()).hexdigest()
    invitation = db.scalar(select(Invitation).where(Invitation.token_hash == token_hash))
    if not invitation or invitation.accepted_at:
        raise HTTPException(400, "Invitation is invalid or has already been used")
    expiry = invitation.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry < now_utc():
        raise HTTPException(400, "Invitation has expired")
    invited_user = db.get(User, invitation.user_id)
    if not invited_user:
        raise HTTPException(404, "Invited account no longer exists")
    invited_user.password_hash = hash_password(payload.password)
    invitation.accepted_at = now_utc()
    log_audit(db, invited_user, "member.invitation_accepted", "invitation", invitation.id)
    db.commit()
    return {"ok": True, "message": "Invitation accepted. You can now sign in."}


@app.patch(settings.api_v1_prefix + "/members/{member_id}")
def update_member(member_id: str, payload: MemberUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    member = db.get(User, member_id)
    if not member:
        raise HTTPException(404, "Member not found")
    require_same_group(user, member.group_id)
    is_self = member.id == user.id
    is_leader = user.role in ("leader", "group_admin")
    if not is_self and not is_leader:
        raise HTTPException(403, "Only a group leader or group admin can update another member's profile")
    profile = db.scalar(select(MemberProfile).where(MemberProfile.user_id == member_id))
    data = payload.model_dump(exclude_unset=True)
    if is_self and not is_leader:
        allowed_self_fields = {"available_today", "available_hours_per_day", "preferred_work", "preferred_language"}
        forbidden = set(data) - allowed_self_fields
        if forbidden:
            raise HTTPException(403, "Members may update only their language, availability and work preferences. Skills and capacity require leader verification.")
    if "preferred_language" in data:
        member.preferred_language = data.pop("preferred_language")
    for key, value in data.items():
        if profile and hasattr(profile, key):
            setattr(profile, key, value)
    log_audit(db, user, "member.updated", "user", member_id, {"fields": list(payload.model_fields_set)})
    db.commit()
    return {"ok": True}


@app.get(settings.api_v1_prefix + "/templates")
def list_templates(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(ProductTemplate).where(ProductTemplate.organization_id == user.organization_id, ProductTemplate.is_active.is_(True))).all()
    return [{"id": t.id, "name": t.name, "category": t.category, "unit": t.unit, "version": t.version,
             "operations": t.operations, "materials": t.materials, "qc_checks": t.qc_checks, "instructions": t.instructions} for t in rows]


@app.post(settings.api_v1_prefix + "/templates")
def create_template(payload: TemplateCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    template = ProductTemplate(organization_id=user.organization_id, name=payload.name, category=payload.category, unit=payload.unit,
                               operations=payload.operations, materials=payload.materials, qc_checks=payload.qc_checks, instructions=payload.instructions)
    db.add(template)
    db.flush()
    log_audit(db, user, "template.created", "product_template", template.id, {"name": template.name})
    db.commit()
    return {"id": template.id, "name": template.name, "version": template.version}


@app.get(settings.api_v1_prefix + "/buyers")
def list_buyers(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    rows = db.scalars(select(Buyer).where(Buyer.organization_id == user.organization_id).order_by(Buyer.name)).all()
    return [{"id": b.id, "name": b.name, "contact_name": b.contact_name, "email": b.email, "phone": b.phone, "verified": b.verified} for b in rows]


@app.post(settings.api_v1_prefix + "/buyers")
def create_buyer(payload: BuyerCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    buyer = Buyer(organization_id=user.organization_id, **payload.model_dump())
    db.add(buyer)
    db.flush()
    log_audit(db, user, "buyer.created", "buyer", buyer.id, {"name": buyer.name})
    db.commit()
    db.refresh(buyer)
    return {"id": buyer.id, "name": buyer.name}


@app.get(settings.api_v1_prefix + "/orders")
def list_orders(status_filter: str | None = Query(default=None, alias="status"), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    query = select(Order).where(Order.group_id == group_scope(user)).order_by(desc(Order.created_at))
    if status_filter:
        query = query.where(Order.status == status_filter)
    rows = db.scalars(query).all()
    output = []
    for o in rows:
        buyer = db.get(Buyer, o.buyer_id) if o.buyer_id else None
        order_tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == o.id)).all()
        template = db.get(ProductTemplate, o.template_id) if o.template_id else None
        operations = [str(op.get("name") or op.get("operation") or "") for op in (template.operations if template else [])]
        ratios = [min(1.0, sum(t.accepted_quantity for t in order_tasks if t.operation == op) / max(1, o.quantity)) for op in operations]
        completion = min(ratios) if ratios else min(1.0, sum(t.accepted_quantity for t in order_tasks) / max(1, o.quantity))
        output.append({"id": o.id, "order_code": o.order_code, "product_name": o.product_name, "category": o.category,
                       "buyer_name": buyer.name if buyer else "Buyer", "quantity": o.quantity, "unit": o.unit,
                       "deadline": o.deadline.isoformat() if o.deadline else None, "status": o.status,
                       "quote_paise": o.quote_paise, "total_cost_paise": o.total_cost_paise,
                       "target_margin_bps": o.target_margin_bps, "quote_version": o.quote_version, "cost_breakdown": o.cost_breakdown,
                       "completion_pct": round(completion * 100, 1)})
    return output


@app.post(settings.api_v1_prefix + "/orders")
def create_order(payload: OrderCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    if payload.template_id:
        template = db.get(ProductTemplate, payload.template_id)
        if not template or template.organization_id != user.organization_id:
            raise HTTPException(404, "Product template not found")
    buyer = db.scalar(select(Buyer).where(Buyer.organization_id == user.organization_id, Buyer.name == payload.buyer_name))
    if not buyer:
        buyer = Buyer(organization_id=user.organization_id, name=payload.buyer_name, verified=False)
        db.add(buyer)
        db.flush()
    order = Order(organization_id=user.organization_id, group_id=user.group_id, buyer_id=buyer.id, template_id=payload.template_id,
                  order_code="SG-" + uuid4().hex[:8].upper(), product_name=payload.product_name, category=payload.category,
                  quantity=payload.quantity, unit=payload.unit, deadline=payload.deadline, specifications=payload.specifications,
                  source=payload.source, created_by=user.id)
    db.add(order)
    db.flush()
    log_audit(db, user, "order.created", "order", order.id, {"order_code": order.order_code, "quantity": order.quantity})
    db.commit()
    return {"id": order.id, "order_code": order.order_code, "status": order.status, "buyer_name": buyer.name}


@app.get(settings.api_v1_prefix + "/orders/{order_id}")
def get_order(order_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    buyer = db.get(Buyer, order.buyer_id) if order.buyer_id else None
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
    return {"id": order.id, "order_code": order.order_code, "product_name": order.product_name, "category": order.category,
            "buyer_name": buyer.name if buyer else None, "quantity": order.quantity, "unit": order.unit,
            "deadline": order.deadline.isoformat() if order.deadline else None, "status": order.status,
            "specifications": order.specifications, "cost_breakdown": order.cost_breakdown, "total_cost_paise": order.total_cost_paise,
            "quote_paise": order.quote_paise, "target_margin_bps": order.target_margin_bps,
            "allocation_approved": order.allocation_approved,
            "tasks": [{"id": t.id, "operation": t.operation, "member_id": t.assigned_user_id,
                       "member_name": db.get(User, t.assigned_user_id).full_name if db.get(User, t.assigned_user_id) else "Member",
                       "planned_quantity": t.planned_quantity, "completed_quantity": t.completed_quantity,
                       "accepted_quantity": t.accepted_quantity, "rate_paise": t.rate_paise, "status": t.status,
                       "approval_status": t.approval_status, "member_accepted": t.member_accepted} for t in tasks]}


@app.post(settings.api_v1_prefix + "/orders/{order_id}/costing")
def order_costing(order_id: str, payload: CostingRequest, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    if order.status not in ("draft", "quoted"):
        raise HTTPException(409, "Pricing is locked after the buyer accepts the quotation")
    result = calculate_costing(order.quantity, payload.model_dump())
    order.cost_breakdown = result
    order.total_cost_paise = result["total_cost_paise"]
    order.quote_paise = result["quote_paise"]
    order.target_margin_bps = result["target_margin_bps"]
    order.quote_version += 1
    if order.status == "draft":
        order.status = "quoted"
    log_audit(db, user, "order.costed", "order", order.id, {"quote_version": order.quote_version, "total_cost_paise": order.total_cost_paise})
    db.commit()
    return result


@app.post(settings.api_v1_prefix + "/orders/{order_id}/accept-quote")
def accept_quote(order_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    if order.status == "accepted":
        return {"ok": True, "status": order.status, "already_accepted": True}
    if order.status != "quoted":
        raise HTTPException(409, "Only a quoted order can be accepted")
    if order.quote_paise <= 0:
        raise HTTPException(400, "Calculate and review a quote first")
    order.status = "accepted"
    log_audit(db, user, "order.quote_accepted", "order", order.id, {"quote_paise": order.quote_paise})
    db.commit()
    return {"ok": True, "status": order.status}


@app.post(settings.api_v1_prefix + "/orders/{order_id}/allocations/generate")
def generate_allocation(order_id: str, days_available: int = Query(7, ge=1, le=90), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "production_coordinator"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    if order.status not in ("accepted", "in_production"):
        raise HTTPException(409, "Accept the buyer quotation before preparing a production allocation")
    profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
    members = [{"id": u.id, "full_name": u.full_name, "skills": p.skills or [], "skill_levels": p.skill_levels or {},
                "preferred_work": p.preferred_work or [], "capacity_per_day": p.capacity_per_day,
                "verified_skills": p.verified_skills or [], "available_today": p.available_today} for p, u in profiles]
    template = db.get(ProductTemplate, order.template_id) if order.template_id else None
    operations = template.operations if template else None
    result = generate_fair_allocation(order.quantity, members, operations, days_available)
    # Replace only prior unapproved proposals; approved/active task history is preserved.
    old_proposals = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id, ProductionTask.approval_status == "pending")).all()
    for task in old_proposals:
        db.delete(task)
    created = []
    for row in result.get("allocations", []):
        task = ProductionTask(organization_id=user.organization_id, group_id=order.group_id, order_id=order.id,
                             assigned_user_id=row["member_id"], operation=row["operation"], planned_quantity=row["planned_quantity"],
                             rate_paise=row["rate_paise"], due_at=order.deadline, status="proposed", approval_status="pending")
        db.add(task)
        created.append(task)
    log_audit(db, user, "allocation.proposed", "order", order.id, {"feasible": result["feasible"], "task_count": len(created)})
    db.commit()
    result["proposal_task_count"] = len(created)
    result["proposal_status"] = "awaiting_member_and_leader_approval"
    return result


@app.post(settings.api_v1_prefix + "/orders/{order_id}/allocations/approve")
def approve_allocation(order_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id, ProductionTask.approval_status == "pending").with_for_update()).all()
    if not tasks:
        raise HTTPException(400, "No pending allocation proposal")
    not_accepted = [task for task in tasks if not task.member_accepted]
    if not_accepted:
        raise HTTPException(409, f"{len(not_accepted)} assignment(s) are still awaiting member acceptance")
    for task in tasks:
        task.approval_status = "approved"
        task.status = "accepted"
    order.allocation_approved = True
    order.status = "in_production"
    log_audit(db, user, "allocation.approved", "order", order.id, {"task_count": len(tasks)})
    db.commit()
    return {"ok": True, "tasks_activated": len(tasks), "status": order.status}


@app.get(settings.api_v1_prefix + "/tasks/mine")
def my_tasks(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(ProductionTask).where(ProductionTask.assigned_user_id == user.id).order_by(ProductionTask.due_at)).all()
    return [{"id": t.id, "order_id": t.order_id, "order_code": db.get(Order, t.order_id).order_code if db.get(Order, t.order_id) else "",
             "product_name": db.get(Order, t.order_id).product_name if db.get(Order, t.order_id) else "",
             "operation": t.operation, "planned_quantity": t.planned_quantity, "completed_quantity": t.completed_quantity,
             "accepted_quantity": t.accepted_quantity, "rate_paise": t.rate_paise, "due_at": t.due_at.isoformat() if t.due_at else None,
             "status": t.status, "approval_status": t.approval_status, "member_accepted": t.member_accepted} for t in rows]


@app.post(settings.api_v1_prefix + "/tasks/{task_id}/accept")
def accept_task(task_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = db.scalar(select(ProductionTask).where(ProductionTask.id == task_id).with_for_update())
    if not task:
        raise HTTPException(404, "Task not found")
    require_same_group(user, task.group_id)
    if task.assigned_user_id != user.id:
        raise HTTPException(403, "Only the assigned member can accept this task")
    if task.approval_status == "approved" and task.member_accepted:
        return {"ok": True, "status": task.status, "already_accepted": True}
    if task.approval_status != "pending":
        raise HTTPException(409, "Task is not awaiting member acceptance")
    task.member_accepted = True
    task.status = "member_accepted"
    db.add(TaskEvent(task_id=task.id, actor_id=user.id, event_type="member_accepted", quantity=0, note="Member accepted the proposed assignment"))
    log_audit(db, user, "task.member_accepted", "task", task.id)
    db.commit()
    return {"ok": True, "status": task.status, "message": "Your acceptance is recorded. The group leader must approve the allocation."}


@app.post(settings.api_v1_prefix + "/tasks/{task_id}/progress")
def update_progress(task_id: str, payload: ProgressUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = db.scalar(select(ProductionTask).where(ProductionTask.id == task_id).with_for_update())
    if not task:
        raise HTTPException(404, "Task not found")
    require_same_group(user, task.group_id)
    if task.assigned_user_id != user.id and user.role not in ("leader", "group_admin", "production_coordinator"):
        raise HTTPException(403, "Only the assigned member or an authorised production role can report progress")
    if task.approval_status != "approved" or not task.member_accepted:
        raise HTTPException(409, "Member acceptance and leader approval are both required before progress can be recorded")
    if task.status not in ("accepted", "in_progress", "rework_required", "submitted"):
        raise HTTPException(409, "Accept the assignment before reporting production")
    if payload.mutation_id:
        prior = db.scalar(select(SyncMutation).where(SyncMutation.group_id == task.group_id, SyncMutation.mutation_id == payload.mutation_id))
        if prior:
            return {"ok": True, "duplicate": True, **prior.response}
    if task.completed_quantity + payload.quantity > task.planned_quantity:
        raise HTTPException(422, "Progress cannot exceed the assigned quantity")
    task.completed_quantity += payload.quantity
    task.status = "submitted" if task.completed_quantity == task.planned_quantity else "in_progress"
    db.add(TaskEvent(task_id=task.id, actor_id=user.id, event_type="progress", quantity=payload.quantity, note=payload.note, evidence_url=payload.evidence_url))
    response = {"completed_quantity": task.completed_quantity, "remaining_quantity": task.planned_quantity - task.completed_quantity, "status": task.status}
    if payload.mutation_id:
        db.add(SyncMutation(organization_id=user.organization_id, group_id=task.group_id, user_id=user.id,
                            mutation_id=payload.mutation_id, mutation_type="task_progress", entity_id=task.id,
                            payload={"quantity": payload.quantity, "note": payload.note}, status="accepted", response=response))
    log_audit(db, user, "task.progress_reported", "task", task.id, {"quantity": payload.quantity})
    db.commit()
    return {"ok": True, **response}


@app.get(settings.api_v1_prefix + "/inventory")
def list_inventory(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    rows = db.scalars(select(InventoryItem).where(InventoryItem.group_id == group_scope(user)).order_by(InventoryItem.name)).all()
    return [{"id": i.id, "name": i.name, "unit": i.unit, "quantity": i.quantity_milli / 1000,
             "reorder_level": i.reorder_level_milli / 1000, "unit_cost_paise": i.unit_cost_paise,
             "low_stock": i.quantity_milli <= i.reorder_level_milli} for i in rows]


@app.post(settings.api_v1_prefix + "/inventory/movements")
def inventory_movement(payload: InventoryMovementIn, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "production_coordinator", "treasurer"))):
    item = db.scalar(select(InventoryItem).where(InventoryItem.id == payload.item_id).with_for_update())
    if not item:
        raise HTTPException(404, "Inventory item not found")
    require_same_group(user, item.group_id)
    delta = payload.quantity_milli if payload.movement_type in ("receive", "return", "adjustment") else -payload.quantity_milli
    if item.quantity_milli + delta < 0:
        raise HTTPException(409, "Insufficient available stock")
    item.quantity_milli += delta
    db.add(InventoryMovement(item_id=item.id, actor_id=user.id, movement_type=payload.movement_type,
                             quantity_milli=payload.quantity_milli, reference=payload.reference, notes=payload.notes))
    log_audit(db, user, "inventory.movement", "inventory_item", item.id, {"type": payload.movement_type, "quantity_milli": payload.quantity_milli})
    db.commit()
    return {"ok": True, "quantity": item.quantity_milli / 1000}


@app.get(settings.api_v1_prefix + "/quality/inspections")
def list_inspections(db: Session = Depends(get_db), user: User = Depends(require_roles("inspector", "leader", "group_admin", "production_coordinator"))):
    rows = db.scalars(select(QCInspection).where(QCInspection.group_id == group_scope(user)).order_by(desc(QCInspection.created_at))).all()
    return [{"id": i.id, "order_id": i.order_id, "task_id": i.task_id, "inspector_id": i.inspector_id,
             "submitted_quantity": i.submitted_quantity, "accepted_quantity": i.accepted_quantity,
             "rejected_quantity": i.rejected_quantity, "result": i.result, "remarks": i.remarks,
             "evidence_url": i.evidence_url, "created_at": i.created_at.isoformat()} for i in rows]


@app.post(settings.api_v1_prefix + "/tasks/{task_id}/inspections")
def create_inspection(task_id: str, payload: InspectionCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = db.scalar(select(ProductionTask).where(ProductionTask.id == task_id).with_for_update())
    if not task:
        raise HTTPException(404, "Task not found")
    require_same_group(user, task.group_id)
    if task.assigned_user_id != user.id and user.role not in ("inspector", "leader", "group_admin", "production_coordinator"):
        raise HTTPException(403, "Only the assigned member or an authorised quality or production role can submit this inspection")
    pending_inspection = db.scalar(select(QCInspection.id).where(
        QCInspection.task_id == task.id, QCInspection.result == "pending").limit(1))
    if pending_inspection:
        raise HTTPException(409, "Resolve the existing pending inspection before submitting another batch for this task")
    available_for_inspection = task.completed_quantity - task.accepted_quantity
    if payload.submitted_quantity > available_for_inspection:
        raise HTTPException(422, f"Inspection quantity exceeds unaccepted completed work ({max(0, available_for_inspection)} available)")
    order = db.get(Order, task.order_id)
    inspection = QCInspection(organization_id=user.organization_id, group_id=task.group_id, order_id=task.order_id, task_id=task.id,
                               inspector_id=user.id, submitted_quantity=payload.submitted_quantity,
                               checklist=payload.checklist, remarks=payload.remarks, evidence_url=payload.evidence_url)
    db.add(inspection)
    db.flush()
    log_audit(db, user, "quality.submitted", "inspection", inspection.id)
    db.commit()
    return {"id": inspection.id, "result": inspection.result, "status": "awaiting_human_review"}


@app.post(settings.api_v1_prefix + "/quality/inspections/{inspection_id}/review")
def review_inspection(inspection_id: str, payload: InspectionReview, db: Session = Depends(get_db), user: User = Depends(require_roles("inspector", "leader", "group_admin"))):
    inspection = db.scalar(select(QCInspection).where(QCInspection.id == inspection_id).with_for_update())
    if not inspection:
        raise HTTPException(404, "Inspection not found")
    require_same_group(user, inspection.group_id)
    if inspection.result != "pending":
        raise HTTPException(409, "This inspection has already been reviewed")
    if payload.accepted_quantity + payload.rejected_quantity != inspection.submitted_quantity:
        raise HTTPException(422, "Accepted plus rejected quantity must equal submitted quantity")
    if payload.result == "accepted" and payload.rejected_quantity != 0:
        raise HTTPException(422, "An accepted inspection cannot contain rejected quantity")
    if payload.result == "rejected" and payload.accepted_quantity != 0:
        raise HTTPException(422, "A rejected inspection cannot contain accepted quantity")
    if payload.result == "rework" and payload.rejected_quantity <= 0:
        raise HTTPException(422, "A rework inspection must identify at least one rejected unit")
    task = db.scalar(select(ProductionTask).where(ProductionTask.id == inspection.task_id).with_for_update())
    if task.accepted_quantity + inspection.submitted_quantity > task.completed_quantity:
        raise HTTPException(409, "Inspection quantities no longer reconcile with completed production")
    inspection.accepted_quantity = payload.accepted_quantity
    inspection.rejected_quantity = payload.rejected_quantity
    inspection.result = payload.result
    inspection.remarks = payload.remarks or inspection.remarks
    inspection.reviewed_at = now_utc()
    if payload.accepted_quantity:
        task.accepted_quantity += payload.accepted_quantity
        amount = payload.accepted_quantity * task.rate_paise
        db.add(LedgerEntry(organization_id=user.organization_id, group_id=task.group_id, member_id=task.assigned_user_id,
                           order_id=task.order_id, task_id=task.id, entry_type="earned", amount_paise=amount,
                           description=f"QC accepted {payload.accepted_quantity} units of {task.operation}",
                           source_ref=f"qc:{inspection.id}", created_by=user.id))
    if payload.rejected_quantity > 0:
        # Rejected units are removed from current good output. The task event and
        # inspection preserve the attempted quantity for the full audit trail.
        task.completed_quantity = max(task.accepted_quantity, task.completed_quantity - payload.rejected_quantity)
        task.status = "rework_required"
    elif task.accepted_quantity >= task.planned_quantity:
        task.status = "accepted_complete"
    elif payload.accepted_quantity > 0:
        task.status = "in_progress"
    log_audit(db, user, "quality.reviewed", "inspection", inspection.id,
              {"accepted": payload.accepted_quantity, "rejected": payload.rejected_quantity, "result": payload.result})
    db.commit()
    return {"ok": True, "accepted_quantity": inspection.accepted_quantity, "rejected_quantity": inspection.rejected_quantity, "task_status": task.status}


@app.get(settings.api_v1_prefix + "/earnings")
def earnings(member_id: str | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    target_id = member_id or user.id
    if user.role == "member" and target_id != user.id:
        raise HTTPException(403, "Members can only view their own earnings")
    target = db.get(User, target_id)
    if not target:
        raise HTTPException(404, "Member not found")
    require_same_group(user, target.group_id)
    rows = db.scalars(select(LedgerEntry).where(LedgerEntry.member_id == target_id).order_by(desc(LedgerEntry.created_at))).all()
    earned = sum(x.amount_paise for x in rows if x.entry_type in ("earned", "adjustment"))
    paid = abs(sum(x.amount_paise for x in rows if x.entry_type == "payout"))
    return {"member": {"id": target.id, "name": target.full_name, "language": target.preferred_language},
            "total_earned_paise": earned, "total_paid_paise": paid, "pending_paise": max(0, earned - paid),
            "total_earned_rupees": money_rupees(earned), "total_paid_rupees": money_rupees(paid), "pending_rupees": money_rupees(max(0, earned - paid)),
            "entries": [{"id": x.id, "order_id": x.order_id, "task_id": x.task_id, "type": x.entry_type,
                         "amount_paise": x.amount_paise, "amount_rupees": money_rupees(x.amount_paise),
                         "description": x.description, "created_at": x.created_at.isoformat()} for x in rows]}


@app.post(settings.api_v1_prefix + "/settlements/draft")
def draft_settlement(order_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "treasurer", "group_admin"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    if order.status == "settled":
        raise HTTPException(409, "This order has already been settled")
    existing = db.scalar(select(Settlement).where(Settlement.order_id == order.id, Settlement.status.in_(["draft", "pending_approval", "approved"])))
    if existing:
        raise HTTPException(409, "An open settlement already exists for this order")
    entries = db.scalars(select(LedgerEntry).where(LedgerEntry.order_id == order.id, LedgerEntry.entry_type == "earned")).all()
    # Keep lines at task/operation level: one member can perform cutting and stitching
    # at different agreed piece rates. Aggregating by member would misstate quantities.
    task_totals: dict[str, dict[str, int | str]] = {}
    for entry in entries:
        if not entry.task_id:
            continue
        task = db.get(ProductionTask, entry.task_id)
        if not task or task.rate_paise <= 0:
            continue
        row = task_totals.setdefault(task.id, {
            "member_id": entry.member_id, "operation": task.operation,
            "accepted_quantity": 0, "gross_paise": 0, "rate_paise": task.rate_paise,
        })
        row["gross_paise"] = int(row["gross_paise"]) + entry.amount_paise
        row["accepted_quantity"] = int(row["accepted_quantity"]) + entry.amount_paise // task.rate_paise
    if not task_totals:
        raise HTTPException(400, "No accepted work is available for settlement")
    total_paise = sum(int(row["gross_paise"]) for row in task_totals.values())
    group = db.get(SHGGroup, order.group_id)
    settlement = Settlement(organization_id=user.organization_id, group_id=order.group_id, order_id=order.id,
                            status="pending_approval", total_paise=total_paise, approval_quorum=group.approval_quorum if group else 2, created_by=user.id)
    db.add(settlement)
    db.flush()
    for task_id, row in task_totals.items():
        gross = int(row["gross_paise"])
        db.add(SettlementLine(settlement_id=settlement.id, member_id=str(row["member_id"]), task_id=task_id,
                              operation=str(row["operation"]), accepted_quantity=int(row["accepted_quantity"]),
                              rate_paise=int(row["rate_paise"]), gross_paise=gross, adjustment_paise=0, net_paise=gross))
    log_audit(db, user, "settlement.drafted", "settlement", settlement.id, {"total_paise": settlement.total_paise})
    db.commit()
    return {"id": settlement.id, "status": settlement.status, "total_paise": settlement.total_paise,
            "total_rupees": money_rupees(settlement.total_paise), "approval_quorum": settlement.approval_quorum,
            "member_count": len({str(row["member_id"]) for row in task_totals.values()}), "line_count": len(task_totals)}


@app.get(settings.api_v1_prefix + "/settlements")
def list_settlements(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "treasurer", "group_admin"))):
    rows = db.scalars(select(Settlement).where(Settlement.group_id == group_scope(user)).order_by(desc(Settlement.created_at))).all()
    output = []
    for s in rows:
        approvals = db.scalars(select(Approval).where(Approval.entity_type == "settlement", Approval.entity_id == s.id, Approval.decision == "approved")).all()
        lines = db.scalars(select(SettlementLine).where(SettlementLine.settlement_id == s.id)).all()
        output.append({"id": s.id, "order_id": s.order_id, "order_code": db.get(Order, s.order_id).order_code if db.get(Order, s.order_id) else "",
                       "status": s.status, "total_paise": s.total_paise, "total_rupees": money_rupees(s.total_paise),
                       "approval_count": len(approvals), "approval_quorum": s.approval_quorum, "member_count": len({line.member_id for line in lines}),
                       "line_count": len(lines),
                       "payment_reference": s.payment_reference})
    return output


@app.get(settings.api_v1_prefix + "/settlements/{settlement_id}")
def get_settlement(settlement_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "treasurer", "group_admin"))):
    settlement = db.get(Settlement, settlement_id)
    if not settlement:
        raise HTTPException(404, "Settlement not found")
    require_same_group(user, settlement.group_id)
    lines = db.scalars(select(SettlementLine).where(SettlementLine.settlement_id == settlement.id)).all()
    approvals = db.scalars(select(Approval).where(Approval.entity_type == "settlement", Approval.entity_id == settlement.id)).all()
    return {"id": settlement.id, "order_id": settlement.order_id, "status": settlement.status, "total_paise": settlement.total_paise,
            "total_rupees": money_rupees(settlement.total_paise), "approval_quorum": settlement.approval_quorum,
            "lines": [{"member_id": l.member_id, "member_name": db.get(User, l.member_id).full_name if db.get(User, l.member_id) else "Member",
                       "task_id": l.task_id, "operation": l.operation,
                       "accepted_quantity": l.accepted_quantity, "rate_paise": l.rate_paise, "gross_paise": l.gross_paise,
                       "adjustment_paise": l.adjustment_paise, "net_paise": l.net_paise, "net_rupees": money_rupees(l.net_paise)} for l in lines],
            "approvals": [{"approver": db.get(User, a.approver_id).full_name if db.get(User, a.approver_id) else "Approver", "decision": a.decision, "comments": a.comments} for a in approvals]}


@app.post(settings.api_v1_prefix + "/settlements/{settlement_id}/approve")
def approve_settlement(settlement_id: str, payload: SettlementApproval, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "treasurer", "group_admin"))):
    settlement = db.scalar(select(Settlement).where(Settlement.id == settlement_id).with_for_update())
    if not settlement:
        raise HTTPException(404, "Settlement not found")
    require_same_group(user, settlement.group_id)
    if settlement.status not in ("pending_approval", "draft"):
        raise HTTPException(409, "Settlement is no longer awaiting approval")
    existing = db.scalar(select(Approval).where(Approval.entity_type == "settlement", Approval.entity_id == settlement.id, Approval.approver_id == user.id))
    if existing:
        raise HTTPException(409, "You have already submitted a decision")
    db.add(Approval(organization_id=user.organization_id, group_id=settlement.group_id, entity_type="settlement", entity_id=settlement.id,
                    approver_id=user.id, decision=payload.decision, comments=payload.comments))
    db.flush()
    if payload.decision == "rejected":
        settlement.status = "rejected"
    else:
        count = db.scalar(select(func.count(Approval.id)).where(Approval.entity_type == "settlement", Approval.entity_id == settlement.id, Approval.decision == "approved")) or 0
        if count >= settlement.approval_quorum:
            settlement.status = "approved"
    log_audit(db, user, "settlement.approval", "settlement", settlement.id, {"decision": payload.decision})
    db.commit()
    return {"ok": True, "status": settlement.status, "approvals_needed": max(0, settlement.approval_quorum - (db.scalar(select(func.count(Approval.id)).where(Approval.entity_type == "settlement", Approval.entity_id == settlement.id, Approval.decision == "approved")) or 0))}


@app.post(settings.api_v1_prefix + "/settlements/{settlement_id}/mark-paid")
def mark_settlement_paid(settlement_id: str, payload: PaymentConfirmation, db: Session = Depends(get_db), user: User = Depends(require_roles("treasurer", "group_admin"))):
    settlement = db.scalar(select(Settlement).where(Settlement.id == settlement_id).with_for_update())
    if not settlement:
        raise HTTPException(404, "Settlement not found")
    require_same_group(user, settlement.group_id)
    if settlement.status != "approved":
        raise HTTPException(409, "The group approval quorum must be reached before marking paid")
    if db.scalar(select(LedgerEntry).where(LedgerEntry.source_ref.like(f"payout:{settlement.id}:%"))):
        raise HTTPException(409, "This settlement has already been posted")
    lines = db.scalars(select(SettlementLine).where(SettlementLine.settlement_id == settlement.id)).all()
    payout_by_member: dict[str, int] = defaultdict(int)
    for line in lines:
        payout_by_member[line.member_id] += line.net_paise
    order_for_payment = db.get(Order, settlement.order_id)
    for member_id, amount_paise in payout_by_member.items():
        db.add(LedgerEntry(organization_id=user.organization_id, group_id=settlement.group_id, member_id=member_id,
                           order_id=settlement.order_id, entry_type="payout", amount_paise=-amount_paise,
                           description=f"Settlement paid for order {order_for_payment.order_code if order_for_payment else settlement.order_id}",
                           source_ref=f"payout:{settlement.id}:{member_id}", created_by=user.id))
    settlement.status = "paid"
    settlement.payment_reference = payload.payment_reference
    settlement.payment_method = payload.payment_method
    settlement.paid_at = now_utc()
    settled_order = db.get(Order, settlement.order_id)
    if settled_order:
        settled_order.status = "settled"
    log_audit(db, user, "settlement.paid_reconciled", "settlement", settlement.id, {"payment_reference": payload.payment_reference, "payment_method": payload.payment_method})
    db.commit()
    return {"ok": True, "status": settlement.status, "message": "Payment reference recorded. This endpoint does not initiate a bank or UPI transfer."}


@app.post(settings.api_v1_prefix + "/rescue/simulate")
def rescue_simulate(order_id: str, days_remaining: int = Query(3, ge=0, le=60), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "production_coordinator"))):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
    profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
    members = [{"id": u.id, "full_name": u.full_name, "capacity_per_day": p.capacity_per_day, "available_today": p.available_today} for p, u in profiles]
    result = calculate_rescue_plan([{"id": t.id, "operation": t.operation, "planned_quantity": t.planned_quantity, "completed_quantity": t.completed_quantity} for t in tasks], members, days_remaining)
    result["order_code"] = order.order_code
    result["disclaimer"] = "Simulation only. No tasks are reassigned until the member and authorised leader approve." 
    return result


@app.post(settings.api_v1_prefix + "/agents/run")
def agent_run(payload: AgentRunRequest, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    data = dict(payload.input_data)
    order = None
    if payload.order_id:
        order = db.get(Order, payload.order_id)
        if not order:
            raise HTTPException(404, "Order not found")
        require_same_group(user, order.group_id)
        data.setdefault("quantity", order.quantity)
        data.setdefault("product_name", order.product_name)
        if order.cost_breakdown:
            data.setdefault("costing", order.cost_breakdown)
        if order.template_id:
            template = db.get(ProductTemplate, order.template_id)
            if template:
                data.setdefault("operations", template.operations)
        profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
        data.setdefault("members", [{"id": u.id, "full_name": u.full_name, "skills": p.skills, "skill_levels": p.skill_levels,
                                      "verified_skills": p.verified_skills, "preferred_work": p.preferred_work,
                                      "capacity_per_day": p.capacity_per_day, "available_today": p.available_today} for p, u in profiles])
        tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
        data.setdefault("tasks", [{"id": t.id, "operation": t.operation, "planned_quantity": t.planned_quantity, "completed_quantity": t.completed_quantity} for t in tasks])
    try:
        output = run_workflow(payload.workflow, data)
    except Exception as exc:
        raise HTTPException(500, f"Agent workflow failed safely: {type(exc).__name__}")
    run = AgentRun(organization_id=user.organization_id, group_id=user.group_id, requested_by=user.id, workflow=payload.workflow,
                   thread_id=uuid4().hex, input_data=data, output_data={k: v for k, v in output.items() if k not in ("input_data", "trace")},
                   agent_trace=output.get("trace", []), status="completed")
    db.add(run)
    db.flush()
    log_audit(db, user, "agent.workflow_completed", "agent_run", run.id, {"workflow": payload.workflow})
    db.commit()
    return {"run_id": run.id, "workflow": run.workflow, "status": run.status, "result": run.output_data, "trace": run.agent_trace,
            "execution_mode": "LangGraph orchestrated deterministic business tools; connect an approved LLM provider for language reasoning."}


@app.get(settings.api_v1_prefix + "/agents/runs")
def agent_runs(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    rows = db.scalars(select(AgentRun).where(AgentRun.group_id == group_scope(user)).order_by(desc(AgentRun.created_at)).limit(30)).all()
    return [{"id": r.id, "workflow": r.workflow, "status": r.status, "created_at": r.created_at.isoformat(), "trace": r.agent_trace} for r in rows]


@app.post(settings.api_v1_prefix + "/voice/command")
def voice_command(payload: VoiceCommandRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    import re
    text = payload.text.strip()
    if payload.task_id:
        task = db.get(ProductionTask, payload.task_id)
        if not task or task.group_id != user.group_id or (user.role == "member" and task.assigned_user_id != user.id):
            raise HTTPException(404, "Task not found")
    # Browser speech recognition may return ASCII or Devanagari digits.
    normalized = text.translate(str.maketrans("०१२३४५६७८९", "0123456789"))
    numbers = [int(x) for x in re.findall(r"(?<!\w)\d{1,6}(?!\w)", normalized)]
    lower = normalized.lower()
    command = "report_progress" if any(word in lower for word in ["completed", "done", "पूरा", "ಮುಗಿದ", "काम", "बना", "हो गया"]) else "unknown"
    return {"intent": command, "extracted_quantity": numbers[0] if numbers else None, "language": payload.language,
            "requires_confirmation": True, "original_text": text,
            "prompt": "Review the interpreted quantity and task before saving. This endpoint does not update production records."}


@app.post(settings.api_v1_prefix + "/integrations/bhashini/translate")
async def bhashini_translate(text: str, source_language: str = "en", target_language: str = "hi", user: User = Depends(get_current_user)):
    try:
        translated = await translate_text(text, source_language, target_language)
        return {"translated_text": translated, "source_language": source_language, "target_language": target_language, "provider": "BHASHINI"}
    except BhashiniNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"BHASHINI request failed: {type(exc).__name__}")


@app.post(settings.api_v1_prefix + "/sync/push")
def sync_push(payload: list[SyncMutationIn], db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if len(payload) > 100:
        raise HTTPException(413, "A sync batch may contain at most 100 mutations")
    # A group-row lock serialises concurrent sync batches for the same SHG.
    # The unique (group_id, mutation_id) constraint remains the final safeguard.
    db.scalar(select(SHGGroup).where(SHGGroup.id == user.group_id).with_for_update())
    results = []
    for mutation in payload:
        previous = db.scalar(select(SyncMutation).where(SyncMutation.group_id == user.group_id, SyncMutation.mutation_id == mutation.mutation_id))
        if previous:
            results.append({"mutation_id": mutation.mutation_id, "status": previous.status, "response": previous.response, "duplicate": True})
            continue
        task = db.scalar(select(ProductionTask).where(ProductionTask.id == mutation.entity_id).with_for_update())
        if not task:
            results.append({"mutation_id": mutation.mutation_id, "status": "rejected", "reason": "task_not_found"})
            continue
        require_same_group(user, task.group_id)
        if task.assigned_user_id != user.id and user.role not in ("leader", "group_admin", "production_coordinator"):
            results.append({"mutation_id": mutation.mutation_id, "status": "rejected", "reason": "not_assigned_or_authorised"})
            continue
        response = {}
        if mutation.mutation_type == "task_progress":
            quantity = int(mutation.payload.get("quantity", 0))
            if quantity <= 0 or task.completed_quantity + quantity > task.planned_quantity or task.approval_status != "approved" or not task.member_accepted or task.status not in ("accepted", "in_progress", "rework_required", "submitted"):
                results.append({"mutation_id": mutation.mutation_id, "status": "conflict", "reason": "invalid_quantity_or_unapproved_task"})
                continue
            task.completed_quantity += quantity
            task.status = "submitted" if task.completed_quantity == task.planned_quantity else "in_progress"
            db.add(TaskEvent(task_id=task.id, actor_id=user.id, event_type="offline_progress", quantity=quantity, note=mutation.payload.get("note")))
            response = {"completed_quantity": task.completed_quantity, "remaining_quantity": task.planned_quantity - task.completed_quantity}
        else:
            note = str(mutation.payload.get("note", ""))[:1000]
            db.add(TaskEvent(task_id=task.id, actor_id=user.id, event_type="blocker", quantity=0, note=note))
            response = {"blocker_recorded": True}
        record = SyncMutation(organization_id=user.organization_id, group_id=user.group_id, user_id=user.id,
                              mutation_id=mutation.mutation_id, mutation_type=mutation.mutation_type, entity_id=mutation.entity_id,
                              payload=mutation.payload, status="accepted", response=response)
        db.add(record)
        db.flush()
        results.append({"mutation_id": mutation.mutation_id, "status": "accepted", "response": response, "duplicate": False})
    db.commit()
    return {"results": results, "processed": len(results)}


@app.post(settings.api_v1_prefix + "/files")
async def upload_private_file(
    file: UploadFile = File(...),
    entity_type: str | None = Query(default=None, max_length=40),
    entity_id: str | None = Query(default=None, max_length=36),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Upload a private image or PDF and bind it to the current SHG workspace."""
    allowed = {
        "image/jpeg": {".jpg", ".jpeg"},
        "image/png": {".png"},
        "image/webp": {".webp"},
        "application/pdf": {".pdf"},
    }
    original = Path(file.filename or "upload").name[:255]
    suffix = Path(original).suffix.lower()
    content_type = (file.content_type or "").lower()
    if content_type not in allowed or suffix not in allowed[content_type]:
        raise HTTPException(415, "Only JPEG, PNG, WebP and PDF files are accepted")
    if entity_type not in (None, "order", "task", "inspection", "member"):
        raise HTTPException(422, "Unsupported file entity type")
    if entity_id and not entity_type:
        raise HTTPException(422, "entity_type is required when entity_id is provided")
    if entity_type == "order" and entity_id:
        entity = db.get(Order, entity_id)
        if not entity or entity.group_id != user.group_id:
            raise HTTPException(404, "Order not found")
        if user.role not in ("leader", "group_admin", "treasurer", "production_coordinator", "inspector"):
            raise HTTPException(403, "Members cannot upload buyer order documents")
    if entity_type == "task" and entity_id:
        entity = db.get(ProductionTask, entity_id)
        if not entity or entity.group_id != user.group_id:
            raise HTTPException(404, "Task not found")
        if entity.assigned_user_id != user.id and user.role not in ("leader", "group_admin", "production_coordinator", "inspector"):
            raise HTTPException(403, "Only the assigned member or an authorised production role can attach task evidence")
    if entity_type == "member" and entity_id:
        entity = db.get(User, entity_id)
        if not entity or entity.group_id != user.group_id:
            raise HTTPException(404, "Member not found")
        if entity.id != user.id and user.role not in ("leader", "group_admin"):
            raise HTTPException(403, "Members may upload only to their own profile")
    if entity_type == "inspection" and entity_id:
        entity = db.get(QCInspection, entity_id)
        if not entity or entity.group_id != user.group_id:
            raise HTTPException(404, "Inspection not found")
        if user.role not in ("inspector", "leader", "group_admin", "production_coordinator"):
            raise HTTPException(403, "Only authorised quality roles can attach inspection evidence")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)
    await file.close()
    if not content:
        raise HTTPException(422, "The uploaded file is empty")
    if len(content) > max_bytes:
        raise HTTPException(413, f"File exceeds the {settings.max_upload_mb} MB upload limit")
    # Basic signature checks prevent accepting a renamed executable or HTML file.
    signatures = {
        "image/jpeg": content.startswith(b"\xff\xd8\xff"),
        "image/png": content.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP",
        "application/pdf": content.startswith(b"%PDF-")
    }
    if not signatures.get(content_type, False):
        raise HTTPException(415, "File content does not match its declared type")
    import hashlib
    storage_name = f"{uuid4().hex}{suffix}"
    root = Path(settings.upload_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    destination = (root / storage_name).resolve()
    if root not in destination.parents:
        raise HTTPException(400, "Invalid storage path")
    destination.write_bytes(content)
    record = StoredFile(organization_id=user.organization_id, group_id=user.group_id, uploaded_by=user.id,
                        entity_type=entity_type, entity_id=entity_id, original_name=original,
                        storage_name=storage_name, content_type=content_type, size_bytes=len(content),
                        sha256=hashlib.sha256(content).hexdigest())
    db.add(record)
    log_audit(db, user, "file.uploaded", "file", record.id, {"content_type": content_type, "size_bytes": len(content), "entity_type": entity_type})
    db.commit()
    return {"id": record.id, "name": record.original_name, "content_type": record.content_type,
            "size_bytes": record.size_bytes, "sha256": record.sha256,
            "url": f"{settings.api_v1_prefix}/files/{record.id}"}


@app.get(settings.api_v1_prefix + "/files/{file_id}")
def get_private_file(file_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record = db.get(StoredFile, file_id)
    if not record or record.group_id != user.group_id:
        raise HTTPException(404, "File not found")
    if record.entity_type == "member" and record.entity_id != user.id and user.role not in ("leader", "group_admin"):
        raise HTTPException(404, "File not found")
    if record.entity_type == "task" and record.entity_id:
        linked_task = db.get(ProductionTask, record.entity_id)
        if not linked_task or (linked_task.assigned_user_id != user.id and user.role not in ("leader", "group_admin", "production_coordinator", "inspector")):
            raise HTTPException(404, "File not found")
    if record.entity_type == "order" and user.role == "member":
        raise HTTPException(404, "File not found")
    if record.entity_type == "inspection" and user.role not in ("inspector", "leader", "group_admin", "production_coordinator"):
        raise HTTPException(404, "File not found")
    root = Path(settings.upload_dir).resolve()
    path = (root / record.storage_name).resolve()
    if root not in path.parents or not path.is_file():
        raise HTTPException(404, "File is unavailable")
    safe_name = record.original_name.replace('"', "")
    disposition = "inline" if record.content_type.startswith("image/") else "attachment"
    return FileResponse(path, media_type=record.content_type, filename=safe_name,
                        content_disposition_type=disposition, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})


@app.get(settings.api_v1_prefix + "/public-data/status")
def public_data(user: User = Depends(get_current_user)):
    return public_data_status()


@app.get(settings.api_v1_prefix + "/public-data/state-enterprises")
def state_enterprises(user: User = Depends(get_current_user)):
    """Read-only state/UT aggregate extracted from the public PIB annexure."""
    return public_state_enterprises()


@app.get(settings.api_v1_prefix + "/public-data/nrlm-village-records")
async def nrlm_records(limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0), user: User = Depends(require_roles("leader", "group_admin", "federation_admin"))):
    try:
        return await fetch_nrlm_village_records(limit, offset)
    except Exception as exc:
        raise HTTPException(502, f"Open Government Data request failed: {type(exc).__name__}")


@app.get(settings.api_v1_prefix + "/reports/summary")
def report_summary(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    group_id = group_scope(user)
    orders = db.scalars(select(Order).where(Order.group_id == group_id)).all()
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.group_id == group_id)).all()
    ledger = db.scalars(select(LedgerEntry).where(LedgerEntry.group_id == group_id)).all()
    return {
        "orders_by_status": {status_name: sum(1 for o in orders if o.status == status_name) for status_name in sorted({o.status for o in orders})},
        "order_count": len(orders),
        "units_ordered": sum(o.quantity for o in orders),
        "units_completed": sum(t.completed_quantity for t in tasks),
        "units_accepted": sum(t.accepted_quantity for t in tasks),
        "earned_paise": sum(e.amount_paise for e in ledger if e.entry_type == "earned"),
        "paid_paise": abs(sum(e.amount_paise for e in ledger if e.entry_type == "payout")),
        "source": "Group operational records. Demo records are marked as sample data.",
    }


@app.get(settings.api_v1_prefix + "/audit")
def audit_log(limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "treasurer", "group_admin"))):
    rows = db.scalars(select(AuditEvent).where(AuditEvent.group_id == user.group_id).order_by(desc(AuditEvent.created_at)).limit(limit)).all()
    return [{"id": r.id, "action": r.action, "entity_type": r.entity_type, "entity_id": r.entity_id, "actor_id": r.actor_id,
             "details": r.details, "created_at": r.created_at.isoformat()} for r in rows]


@app.exception_handler(Exception)
async def unhandled_exception_handler(request, exc):
    # Avoid leaking implementation details or secrets to API clients.
    import logging
    logging.getLogger("sangath").exception("Unhandled API exception", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred", "request_path": request.url.path})

