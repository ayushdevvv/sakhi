from __future__ import annotations
from datetime import datetime, timezone, date, timedelta
from uuid import uuid4
import secrets, hashlib, mimetypes, os
from collections import defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo
import csv
import io
import json

from fastapi import FastAPI, Depends, HTTPException, status, Query, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse, StreamingResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc, text
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.core.security import verify_password, create_access_token, hash_password
from app.core.deps import get_current_user, require_roles
from app.db.session import engine, get_db, SessionLocal
from app.db.base import Base
from app.models.entities import (
    Organization, SHGGroup, User, MemberProfile, ProductTemplate, Buyer, Order,
    ProductionTask, TaskEvent, InventoryItem, InventoryMovement, QCInspection,
    LedgerEntry, Settlement, SettlementLine, Approval, AuditEvent, AgentRun, SyncMutation, Invitation, StoredFile, OnboardingRequest,
    CommunityProfile, CommunityPost, CommunityApplication, ProductTemplateVersion, Supplier, SupplierQuote,
)
from app.schemas.api import (
    LoginRequest, TokenResponse, MemberCreate, MemberUpdate, TemplateCreate,
    OrderCreate, CostingRequest, ProgressUpdate, InspectionCreate, InspectionReview,
    SettlementApproval, PaymentConfirmation, AgentRunRequest, VoiceCommandRequest,
    SyncMutationIn, InventoryMovementIn, BuyerCreate, MemberInvite, AcceptInvite, OnboardingRequestCreate,
    RegisterRequest, DemoLoginRequest, CommunityProfileUpdate, CommunityPostCreate,
    CommunityApplicationCreate, CommunityApplicationUpdate, QualityEvidenceReviewRequest,
    TemplateVersionCreate, SupplierCreate, SupplierQuoteCreate, OrderFileExtractRequest, SpeechSynthesisRequest,
    LanguagePreferenceUpdate, AssistantChatRequest,
)
from app.services.business import calculate_costing, generate_fair_allocation, calculate_rescue_plan, money_rupees
from app.services.audit import audit
from app.services.public_data import public_data_status, public_state_enterprises
from app.agents.workflows import run_workflow
from app.integrations.voice import (start_transcription, get_transcription, synthesize_speech,
    VoiceServiceNotConfigured, VoiceJobNotFound, VoiceLanguageNotSupported)
from app.integrations.storage import store_private_object, read_private_object, iter_private_object, storage_backend
from app.integrations.bedrock import analyze_image_json, converse_json, BedrockNotConfigured, BedrockResponseError
from app.agents.llm import AGENT_CATALOG, active_ai_provider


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
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-SakhiSarthi-Workspace-Role", "X-SakhiSarthi-Demo-Role"],
)


def now_utc():
    return datetime.now(timezone.utc)


def business_today():
    """Availability is a local business-day declaration, not a permanent flag."""
    return now_utc().astimezone(ZoneInfo("Asia/Kolkata")).date()


def member_available_today(profile: MemberProfile) -> bool:
    return bool(profile.available_today and profile.availability_date == business_today())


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
    """Send invitations only through Amazon SES; no third-party SMTP fallback."""
    if not settings.aws_ses_from_email:
        raise RuntimeError("Configure AWS_SES_FROM_EMAIL with a verified Amazon SES identity before sending invitations.")
    subject = "You are invited to join SakhiSarthi"
    body = (
        f"Namaste {name},\n\nYou have been invited to join your group's SakhiSarthi workspace. "
        f"Use this secure, one-time link within 3 days to set your password:\n{invite_url}\n\n"
        "If you were not expecting this invitation, you can ignore this email.\n\nSakhiSarthi Support"
    )
    try:
        import boto3
        boto3.client("ses", region_name=settings.aws_region).send_email(
            Source=settings.aws_ses_from_email,
            Destination={"ToAddresses": [recipient]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
            },
        )
    except Exception as exc:
        raise RuntimeError(f"Amazon SES could not send the invitation: {type(exc).__name__}") from exc


def ensure_role_workspaces(db: Session, organization_id: str, group_id: str, *, public_preview: bool = False):
    """Ensure role identities exist inside the correct synthetic workspace."""
    buyer_name = "SakhiSarthi Sample Buyer" if public_preview else "Aarohan Retail"
    buyer_email = "buyer@preview.sakhisarthi.invalid" if public_preview else "buyer@aarohanretail.invalid"
    federation_email = "federation@preview.sakhisarthi.invalid" if public_preview else "federation@udaan.invalid"
    federation_name = "SakhiSarthi Sample Federation Coordinator" if public_preview else "Udaan Federation Coordinator"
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
    leader_email = "leader@preview.sakhisarthi.invalid" if public_preview else "leader@sakhisarthi.demo"
    existing = db.scalar(select(User).where(User.email == leader_email))
    if existing:
        ensure_role_workspaces(db, existing.organization_id, existing.group_id, public_preview=public_preview)
        return
    org_name = "SakhiSarthi Public Preview Network" if public_preview else "Udaan Federation"
    group_name = "SakhiSarthi Sample Collective" if public_preview else "Udaan Mahila Self Help Group"
    village_name = "Sample Village" if public_preview else "Udaan Village"
    org = Organization(name=org_name, kind="federation", state="Uttar Pradesh", district="Barabanki")
    db.add(org)
    db.flush()
    group = SHGGroup(organization_id=org.id, name=group_name, village=village_name, block="Sample Block" if public_preview else "Udaan Block", district="Barabanki", state="Uttar Pradesh", member_count=12, approval_quorum=2)
    db.add(group)
    db.flush()
    users: list[User] = []
    identity_domain = "preview.sakhisarthi.invalid" if public_preview else "sakhisarthi.demo"
    buyer_email = "buyer@preview.sakhisarthi.invalid" if public_preview else "buyer@aarohanretail.invalid"
    federation_email = "federation@preview.sakhisarthi.invalid" if public_preview else "federation@udaan.invalid"
    demo_users = [
        (leader_email, "Uma Singh", "leader", "hi", secrets.token_urlsafe(32) if public_preview else "Leader@SakhiSarthi2026!"),
        (f"treasurer@{identity_domain}", "Group Treasurer", "treasurer", "hi", secrets.token_urlsafe(32) if public_preview else "Treasurer@2026!"),
        (f"member@{identity_domain}", "Sunita Devi", "member", "hi", secrets.token_urlsafe(32) if public_preview else "Member@SakhiSarthi2026!"),
        (f"inspector@{identity_domain}", "QC Inspector", "inspector", "hi", secrets.token_urlsafe(32) if public_preview else "Inspector@SakhiSarthi2026!"),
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
                        preferred_language=["hi", "kn", "en"][index % 3], password_hash=hash_password("Member@SakhiSarthi2026!"))
            db.add(user)
            db.flush()
        profile = MemberProfile(user_id=user.id, group_id=group.id, member_code=f"UDN-{index+1:03d}",
                                skills=skill_sets[index], skill_levels={s: 2 if s in skill_sets[index] else 1 for s in skill_sets[index]},
                                available_hours_per_day=4 + (index % 3), capacity_per_day=30 + (index % 5) * 5,
                                available_today=index != 11, availability_date=business_today() if index != 11 else None, preferred_work=skill_sets[index], verified_skills=skill_sets[index])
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
    buyer_name = "SakhiSarthi Sample Buyer" if public_preview else "Aarohan Retail"
    federation_name = "SakhiSarthi Sample Federation Coordinator" if public_preview else "Udaan Federation Coordinator"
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
        if settings.effective_database_url.startswith("sqlite"):
            raise RuntimeError("Production requires PostgreSQL; SQLite is supported only for local development")
        if not settings.effective_checkpoint_url:
            raise RuntimeError("Production requires durable PostgreSQL LangGraph checkpoints")
        if not settings.aws_bedrock_enabled or not settings.bedrock_model_id:
            raise RuntimeError("Production requires Amazon Bedrock. Configure AWS_BEDROCK_ENABLED=true and BEDROCK_MODEL_ID.")
        if not settings.aws_s3_bucket:
            raise RuntimeError("Production requires a private Amazon S3 bucket for media and evidence.")
        if not settings.aws_transcribe_enabled or not settings.aws_transcribe_role_arn:
            raise RuntimeError("Production requires the Amazon Transcribe role and AWS_TRANSCRIBE_ENABLED=true.")
        if not settings.aws_polly_enabled:
            raise RuntimeError("Production requires Amazon Polly to be enabled for supported-language audio statements.")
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
    return {"status": "ok", "service": "sakhisarthi-api", "environment": settings.environment,
            "time": now_utc().isoformat(), "demo_mode": settings.demo_mode,
            "seed_demo": settings.seed_demo, "public_workspace_mode": settings.public_workspace_mode,
            "ai_provider": active_ai_provider(), "storage_backend": storage_backend(),
            "voice_input": "amazon_transcribe" if settings.aws_transcribe_enabled else "disabled",
            "voice_output": "amazon_polly" if settings.aws_polly_enabled else "disabled"}


@app.get(settings.api_v1_prefix + "/workspace/session")
@app.get(settings.api_v1_prefix + "/demo/session", include_in_schema=False)
def demo_session(role: str = Query(default="leader"), db: Session = Depends(get_db)):
    """Resolve a role inside the local demo tenant or isolated production public-preview tenant."""
    public_preview = settings.public_workspace_mode
    local_demo = settings.demo_mode and settings.environment.lower() == "development"
    if not (public_preview or local_demo):
        raise HTTPException(status_code=404, detail="Direct workspace entry is disabled")
    public_accounts = {
        "leader": "leader@preview.sakhisarthi.invalid",
        "treasurer": "treasurer@preview.sakhisarthi.invalid",
        "member": "member@preview.sakhisarthi.invalid",
        "inspector": "inspector@preview.sakhisarthi.invalid",
        "buyer": "buyer@preview.sakhisarthi.invalid",
        "federation": "federation@preview.sakhisarthi.invalid",
    }
    local_accounts = {
        "leader": "leader@sakhisarthi.demo",
        "treasurer": "treasurer@sakhisarthi.demo",
        "member": "member@sakhisarthi.demo",
        "inspector": "inspector@sakhisarthi.demo",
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
        result.update({"public_preview": True, "read_only": True, "workspace_label": "SakhiSarthi public workspace"})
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
            "message": "Your request has been received. A SakhiSarthi coordinator will contact you."}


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
    """Report the actual database dialect and enforce the production schema."""
    if settings.is_production and engine.dialect.name != "postgresql":
        raise HTTPException(503, "Production requires PostgreSQL")

    revision = None
    try:
        db.execute(select(1))
        if settings.is_production:
            revision = db.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one_or_none()
            if revision != "0007_daily_member_availability":
                raise HTTPException(503, "Database migrations are not at the expected release")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, f"Database readiness check failed: {type(exc).__name__}")

    return {
        "status": "ready",
        "database": engine.dialect.name,
        "migration": revision,
        "environment": settings.environment,
    }


@app.post(settings.api_v1_prefix + "/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "Email or password is incorrect")
    token = create_access_token(user.id, user.role, user.group_id)
    return {"access_token": token, "user": model_dict_user(user)}


@app.post(settings.api_v1_prefix + "/auth/demo-login", response_model=TokenResponse)
def demo_login(payload: DemoLoginRequest, db: Session = Depends(get_db)):
    """Issue a session for one of the explicitly seeded, synthetic demo identities.

    This route is disabled by default. It never accepts an arbitrary user ID or
    email, and only returns the fixed leader/member identities in the synthetic demo tenant.
    """
    if not settings.demo_accounts_enabled:
        raise HTTPException(404, "Sample workspaces are not enabled on this deployment")
    demo_emails = {
        "leader": "leader@sakhisarthi.demo",
        "member": "member@sakhisarthi.demo",
    }
    email = demo_emails[payload.role]
    user = db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if not user or user.role != payload.role:
        raise HTTPException(503, "Sample workspaces are not ready. Run the demo account seed script first.")
    token = create_access_token(user.id, user.role, user.group_id)
    return {"access_token": token, "user": model_dict_user(user)}


@app.post(settings.api_v1_prefix + "/auth/register", response_model=TokenResponse, status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Create a real, immediately usable account and return its JWT session.

    Self-registration is intentionally limited to group leaders and independent
    workers. Buyer and federation access still requires an organisation-level
    invitation because those roles can see commercially sensitive records.
    """
    email = str(payload.email).strip().lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")

    state = (payload.state or "").strip()
    district = (payload.district or "").strip()
    if payload.role == "leader":
        org_name = (payload.organization_name or "").strip()
        if len(org_name) < 2:
            raise HTTPException(status_code=422, detail="Enter your SHG or organisation name to create a leader workspace.")
        group_name = (payload.group_name or org_name).strip()[:180]
        organization = Organization(name=org_name, kind="shg", state=state, district=district)
        db.add(organization)
        db.flush()
        group = SHGGroup(
            organization_id=organization.id, name=group_name, village="", block="",
            district=district, state=state, member_count=0,
        )
        db.add(group)
        db.flush()
    else:
        # A shared, empty network gives independent workers a place to build a
        # profile before they are invited into a particular SHG.
        organization = db.scalar(select(Organization).where(Organization.name == "SakhiSarthi Community", Organization.kind == "community"))
        if not organization:
            organization = Organization(name="SakhiSarthi Community", kind="community", state="", district="")
            db.add(organization)
            db.flush()
        group = db.scalar(select(SHGGroup).where(
            SHGGroup.organization_id == organization.id,
            SHGGroup.name == "Independent Workers",
        ))
        if not group:
            group = SHGGroup(
                organization_id=organization.id, name="Independent Workers", village="", block="",
                district="", state="", member_count=0,
            )
            db.add(group)
            db.flush()

    user = User(
        organization_id=organization.id, group_id=group.id, email=email,
        full_name=payload.full_name.strip(), password_hash=hash_password(payload.password),
        role=payload.role, preferred_language=payload.preferred_language, phone=(payload.phone or "").strip() or None,
    )
    db.add(user)
    db.flush()
    db.add(CommunityProfile(user_id=user.id, state=state or None, skills=[], work_samples=[], available_for_work=False, profile_visible=False))
    if payload.role == "member":
        db.add(MemberProfile(
            user_id=user.id, group_id=group.id, member_code=f"SNG-{uuid4().hex[:8].upper()}",
            skills=[], skill_levels={}, available_hours_per_day=0, capacity_per_day=0,
            available_today=False, preferred_work=[], verified_skills=[],
        ))
        group.member_count = int(group.member_count or 0) + 1
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.scalar(select(User.id).where(User.email == email)):
            raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
        raise HTTPException(status_code=409, detail="This account could not be created because of a conflicting record. Review the details and try again.")
    db.refresh(user)
    token = create_access_token(user.id, user.role, user.group_id)
    return {"access_token": token, "user": model_dict_user(user)}


@app.get(settings.api_v1_prefix + "/auth/me")
def me(user: User = Depends(get_current_user)):
    return model_dict_user(user)


@app.patch(settings.api_v1_prefix + "/auth/preferences")
def update_auth_preferences(payload: LanguagePreferenceUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    user.preferred_language = payload.preferred_language
    db.commit()
    return {"ok": True, "preferred_language": user.preferred_language}


def _safe_external_url(value: str | None) -> str | None:
    if not value:
        return None
    url = value.strip()
    if not (url.startswith("https://") or url.startswith("http://")):
        raise HTTPException(status_code=422, detail="Links must start with https:// or http://")
    return url


def _community_profile(db: Session, user: User) -> CommunityProfile:
    profile = db.scalar(select(CommunityProfile).where(CommunityProfile.user_id == user.id))
    if not profile:
        profile = CommunityProfile(user_id=user.id, skills=[], work_samples=[])
        db.add(profile)
        db.flush()
    return profile


@app.get(settings.api_v1_prefix + "/community/profile")
def get_community_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = _community_profile(db, user)
    db.commit()
    return {
        "id": user.id, "full_name": user.full_name, "role": user.role,
        "email": user.email, "phone": user.phone, "bio": profile.bio,
        "city": profile.city, "state": profile.state, "skills": profile.skills or [],
        "work_samples": profile.work_samples or [], "available_for_work": profile.available_for_work,
        "profile_visible": profile.profile_visible,
    }


@app.patch(settings.api_v1_prefix + "/community/profile")
def update_community_profile(payload: CommunityProfileUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = _community_profile(db, user)
    values = payload.model_dump(exclude_unset=True)
    if "full_name" in values and values["full_name"] is not None:
        user.full_name = values.pop("full_name").strip()
    if "skills" in values and values["skills"] is not None:
        values["skills"] = list(dict.fromkeys(s.strip()[:60] for s in values["skills"] if s.strip()))[:30]
    if "work_samples" in values and values["work_samples"] is not None:
        samples = []
        for sample in values["work_samples"]:
            row = sample.model_dump()
            row["url"] = _safe_external_url(row.get("url"))
            samples.append(row)
        values["work_samples"] = samples
    for key, value in values.items():
        setattr(profile, key, value)
    db.commit()
    return get_community_profile(db, user)


@app.get(settings.api_v1_prefix + "/community/feed")
def community_feed(db: Session = Depends(get_db), user: User = Depends(get_current_user), limit: int = Query(default=40, ge=1, le=100)):
    rows = db.execute(
        select(CommunityPost, User, CommunityProfile)
        .join(User, User.id == CommunityPost.author_id)
        .join(CommunityProfile, CommunityProfile.user_id == User.id)
        .where(CommunityPost.is_active.is_(True), User.is_active.is_(True), CommunityProfile.profile_visible.is_(True))
        .order_by(desc(CommunityPost.created_at)).limit(limit)
    ).all()
    return [{
        "id": post.id, "post_type": post.post_type, "title": post.title, "body": post.body,
        "skills": post.skills or [], "work_sample_url": post.work_sample_url,
        "created_at": post.created_at.isoformat(),
        "author": {"id": author.id, "full_name": author.full_name, "role": author.role,
                   "city": profile.city, "state": profile.state},
    } for post, author, profile in rows]


@app.post(settings.api_v1_prefix + "/community/posts", status_code=201)
def create_community_post(payload: CommunityPostCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = _community_profile(db, user)
    post = CommunityPost(
        author_id=user.id, post_type=payload.post_type, title=payload.title.strip(),
        body=payload.body.strip(),
        skills=list(dict.fromkeys(s.strip()[:60] for s in payload.skills if s.strip()))[:20],
        work_sample_url=_safe_external_url(payload.work_sample_url),
    )
    # Publishing a post explicitly opts the author into community visibility;
    # email and phone remain private.
    profile.profile_visible = True
    db.add(post)
    db.commit()
    db.refresh(post)
    return {"id": post.id, "status": "published", "created_at": post.created_at.isoformat()}


@app.post(settings.api_v1_prefix + "/community/posts/{post_id}/apply", status_code=201)
def apply_to_hiring_post(post_id: str, payload: CommunityApplicationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    post = db.get(CommunityPost, post_id)
    if not post or not post.is_active or post.post_type != "hiring":
        raise HTTPException(status_code=404, detail="Hiring post not found")
    if post.author_id == user.id:
        raise HTTPException(status_code=409, detail="You cannot apply to your own hiring post.")
    existing = db.scalar(select(CommunityApplication).where(
        CommunityApplication.post_id == post_id,
        CommunityApplication.applicant_id == user.id,
    ))
    if existing:
        raise HTTPException(status_code=409, detail="You have already responded to this opportunity.")
    application = CommunityApplication(post_id=post_id, applicant_id=user.id, message=(payload.message or "").strip() or None)
    db.add(application)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already responded to this opportunity.")
    db.refresh(application)
    return {"id": application.id, "status": application.status, "created_at": application.created_at.isoformat()}


@app.get(settings.api_v1_prefix + "/community/applications")
def community_applications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    outgoing_rows = db.execute(
        select(CommunityApplication, CommunityPost)
        .join(CommunityPost, CommunityPost.id == CommunityApplication.post_id)
        .where(CommunityApplication.applicant_id == user.id)
        .order_by(desc(CommunityApplication.created_at))
    ).all()
    incoming_rows = db.execute(
        select(CommunityApplication, CommunityPost, User)
        .join(CommunityPost, CommunityPost.id == CommunityApplication.post_id)
        .join(User, User.id == CommunityApplication.applicant_id)
        .where(CommunityPost.author_id == user.id)
        .order_by(desc(CommunityApplication.created_at))
    ).all()
    return {
        "outgoing": [{
            "id": application.id, "post_id": post.id, "title": post.title,
            "message": application.message, "status": application.status,
            "created_at": application.created_at.isoformat(),
        } for application, post in outgoing_rows],
        "incoming": [{
            "id": application.id, "post_id": post.id, "title": post.title,
            "applicant": {"id": applicant.id, "full_name": applicant.full_name, "role": applicant.role},
            "message": application.message, "status": application.status,
            "created_at": application.created_at.isoformat(),
        } for application, post, applicant in incoming_rows],
    }


@app.patch(settings.api_v1_prefix + "/community/applications/{application_id}")
def update_community_application(application_id: str, payload: CommunityApplicationUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    application = db.get(CommunityApplication, application_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    post = db.get(CommunityPost, application.post_id)
    if not post:
        raise HTTPException(status_code=404, detail="Hiring post not found")
    if user.id == application.applicant_id:
        if payload.status != "withdrawn":
            raise HTTPException(status_code=403, detail="Applicants can only withdraw their own application.")
    elif user.id == post.author_id:
        if payload.status == "withdrawn":
            raise HTTPException(status_code=400, detail="Only the applicant can withdraw an application.")
    else:
        raise HTTPException(status_code=404, detail="Application not found")
    application.status = payload.status
    db.commit()
    return {"id": application.id, "status": application.status}


@app.get(settings.api_v1_prefix + "/community/workers")
def community_workers(db: Session = Depends(get_db), user: User = Depends(get_current_user), limit: int = Query(default=60, ge=1, le=100)):
    rows = db.execute(
        select(User, CommunityProfile)
        .join(CommunityProfile, CommunityProfile.user_id == User.id)
        .where(User.is_active.is_(True), CommunityProfile.profile_visible.is_(True))
        .order_by(desc(CommunityProfile.available_for_work), User.full_name).limit(limit)
    ).all()
    return [{
        "id": person.id, "full_name": person.full_name, "role": person.role,
        "bio": profile.bio, "city": profile.city, "state": profile.state,
        "skills": profile.skills or [], "work_samples": profile.work_samples or [],
        "available_for_work": profile.available_for_work,
    } for person, profile in rows]


@app.get(settings.api_v1_prefix + "/community/passbook")
def community_passbook(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    entries = db.scalars(select(LedgerEntry).where(LedgerEntry.member_id == user.id).order_by(desc(LedgerEntry.created_at))).all()
    earned = sum(row.amount_paise for row in entries if row.entry_type == "earned")
    paid = abs(sum(row.amount_paise for row in entries if row.entry_type == "payout"))
    return {
        "total_earned_paise": earned, "total_paid_paise": paid,
        "pending_paise": max(0, earned - paid),
        "entries": [{"id": row.id, "type": row.entry_type, "description": row.description,
                     "amount_paise": row.amount_paise, "created_at": row.created_at.isoformat()}
                    for row in entries],
    }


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
    completion_by_order = {}
    for active_order in active_orders:
        order_tasks = [t for t in tasks if t.order_id == active_order.id]
        template_for_order = db.get(ProductTemplate, active_order.template_id) if active_order.template_id else None
        operations = [str(op.get("name") or op.get("operation") or "") for op in (template_for_order.operations if template_for_order else [])]
        stage_ratios = []
        for operation in operations:
            stage_accepted = sum(t.accepted_quantity for t in order_tasks if t.operation == operation)
            stage_ratios.append(min(1.0, stage_accepted / max(1, active_order.quantity)))
        order_ratio = min(stage_ratios) if stage_ratios else min(1.0, sum(t.accepted_quantity for t in order_tasks) / max(1, active_order.quantity))
        completion_by_order[active_order.id] = round(order_ratio * 100, 1)
        progress_units += round(active_order.quantity * order_ratio)
    completed = progress_units
    at_risk = sum(1 for o in active_orders if o.deadline and (as_utc(o.deadline) - now_utc()).total_seconds() < 5 * 86400 and o.status not in ("ready_for_dispatch", "delivered"))
    group = db.get(SHGGroup, group_id)
    recent_orders = []
    for order in orders[:6]:
        buyer = db.get(Buyer, order.buyer_id) if order.buyer_id else None
        recent_orders.append({
            "id": order.id, "code": order.order_code, "product": order.product_name,
            "buyer": buyer.name if buyer else None, "quantity": order.quantity,
            "status": order.status, "deadline": order.deadline.isoformat() if order.deadline else None,
            "completion_pct": completion_by_order.get(order.id, 0),
        })
    return {
        "group": {"id": group_id, "name": group.name if group else "SHG"},
        "metrics": {"active_orders": len(active_orders), "total_members": len(members), "available_today": sum(1 for m in members if member_available_today(m)),
                    "accepted_units": completed, "ordered_units": ordered, "completion_pct": round(completed / max(1, ordered) * 100, 1),
                    "orders_at_risk": at_risk, "pending_earnings_paise": max(0, pending_payout - paid),
                    "pending_earnings_rupees": money_rupees(max(0, pending_payout - paid))},
        "orders": recent_orders,
        "tasks_at_risk": [{"id": t.id, "operation": t.operation, "planned": t.planned_quantity, "completed": t.completed_quantity, "member": db.get(User, t.assigned_user_id).full_name if db.get(User, t.assigned_user_id) else "Member"} for t in tasks if t.completed_quantity < t.planned_quantity][:5],
    }


@app.get(settings.api_v1_prefix + "/members")
def list_members(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    group_id = group_scope(user)
    rows = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == group_id).order_by(User.full_name)).all()
    member_ids = [u.id for _, u in rows]
    task_rows = db.scalars(select(ProductionTask).where(ProductionTask.group_id == group_id, ProductionTask.assigned_user_id.in_(member_ids))).all() if member_ids else []
    activity: dict[str, dict[str, int]] = {}
    for task in task_rows:
        stats = activity.setdefault(task.assigned_user_id, {"task_count": 0, "accepted_units": 0})
        stats["task_count"] += 1
        stats["accepted_units"] += int(task.accepted_quantity or 0)
    return [{"id": u.id, "profile_id": p.id, "name": u.full_name, "email": u.email, "role": u.role, "member_code": p.member_code,
             "skills": p.skills, "skill_levels": p.skill_levels, "available_hours_per_day": p.available_hours_per_day,
             "capacity_per_day": p.capacity_per_day, "available_today": member_available_today(p), "preferred_language": u.preferred_language,
             "preferred_work": p.preferred_work, "task_count": activity.get(u.id, {}).get("task_count", 0),
             "accepted_units": activity.get(u.id, {}).get("accepted_units", 0)} for p, u in rows]


@app.post(settings.api_v1_prefix + "/members")
def create_member(payload: MemberInvite, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    email = payload.email.lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing and existing.role != "member":
        raise HTTPException(409, "This email already belongs to a non member account")

    raw_token = secrets.token_urlsafe(36)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    group = db.get(SHGGroup, user.group_id)
    if not group:
        raise HTTPException(404, "Your group could not be found")

    if existing:
        # A woman may create her member profile before her group leader invites her.
        # Link that independent profile to this SHG instead of rejecting the invite.
        old_group = db.get(SHGGroup, existing.group_id)
        old_organization = db.get(Organization, existing.organization_id)
        if existing.group_id != user.group_id:
            if not old_organization or old_organization.kind != "community":
                raise HTTPException(409, "This member already belongs to another group")
            if old_group:
                old_group.member_count = max(0, int(old_group.member_count or 0) - 1)
            group.member_count = int(group.member_count or 0) + 1
            existing.organization_id = user.organization_id
            existing.group_id = user.group_id
        existing.full_name = payload.full_name.strip() or existing.full_name
        existing.phone = payload.phone or existing.phone
        existing.preferred_language = payload.preferred_language
        new_user = existing
        profile = db.scalar(select(MemberProfile).where(MemberProfile.user_id == existing.id))
        if profile:
            profile.group_id = user.group_id
            profile.member_code = payload.member_code or profile.member_code
            profile.skills = payload.skills or profile.skills
            profile.capacity_per_day = payload.capacity_per_day
            profile.available_hours_per_day = payload.available_hours_per_day
            profile.available_today = False
        else:
            profile = MemberProfile(user_id=existing.id, group_id=user.group_id,
                                    member_code=payload.member_code or f"MEM-{uuid4().hex[:6].upper()}",
                                    skills=payload.skills, capacity_per_day=payload.capacity_per_day,
                                    available_hours_per_day=payload.available_hours_per_day, available_today=False)
            db.add(profile)
        # Earlier unused invitation links are invalidated when a fresh one is issued.
        old_invites = db.scalars(select(Invitation).where(Invitation.user_id == existing.id, Invitation.accepted_at.is_(None))).all()
        for previous in old_invites:
            previous.accepted_at = now_utc()
    else:
        new_user = User(organization_id=user.organization_id, group_id=user.group_id, email=email,
                        full_name=payload.full_name, phone=payload.phone,
                        preferred_language=payload.preferred_language, role="member",
                        password_hash=hash_password(secrets.token_urlsafe(32)))
        db.add(new_user)
        db.flush()
        profile = MemberProfile(user_id=new_user.id, group_id=user.group_id,
                                member_code=payload.member_code or f"MEM-{uuid4().hex[:6].upper()}",
                                skills=payload.skills, capacity_per_day=payload.capacity_per_day,
                                available_hours_per_day=payload.available_hours_per_day, available_today=False)
        db.add(profile)
        group.member_count = int(group.member_count or 0) + 1

    invitation = Invitation(organization_id=user.organization_id, group_id=user.group_id, user_id=new_user.id, email=email,
                            token_hash=token_hash, expires_at=now_utc() + timedelta(days=3))
    db.add(invitation)
    log_audit(db, user, "member.invited", "user", new_user.id, {"email": email, "linked_existing_profile": bool(existing)})
    invite_url = f"{settings.frontend_url}/?invite={raw_token}"
    delivery = "manual_link"
    if settings.is_production and settings.aws_ses_from_email:
        try:
            send_invitation_email(email, payload.full_name, invite_url)
            delivery = "email"
        except Exception:
            # Share the same single use three day link through the SHG's usual channel.
            delivery = "manual_link"
    elif not settings.is_production:
        delivery = "development_link"
    db.commit()
    response = {"id": new_user.id, "profile_id": profile.id, "name": new_user.full_name,
                "member_code": profile.member_code, "invite_expires_at": invitation.expires_at.isoformat(),
                "delivery": delivery, "linked_existing_profile": bool(existing)}
    if delivery != "email":
        response["invite_url"] = invite_url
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
        allowed_self_fields = {"available_today", "available_hours_per_day", "capacity_per_day", "preferred_work", "preferred_language"}
        forbidden = set(data) - allowed_self_fields
        if forbidden:
            raise HTTPException(403, "Members may update their language, availability, daily capacity and work preferences. Skills remain managed by the group leader.")
    if "preferred_language" in data:
        member.preferred_language = data.pop("preferred_language")
    for key, value in data.items():
        if profile and hasattr(profile, key):
            setattr(profile, key, value)
            if key == "available_today":
                profile.availability_date = business_today()
    log_audit(db, user, "member.updated", "user", member_id, {"fields": list(payload.model_fields_set)})
    db.commit()
    return {"ok": True}


@app.get(settings.api_v1_prefix + "/members/me/availability")
def get_my_availability(db: Session = Depends(get_db), user: User = Depends(require_roles("member"))):
    profile = db.scalar(select(MemberProfile).where(MemberProfile.user_id == user.id, MemberProfile.group_id == user.group_id))
    if not profile:
        raise HTTPException(404, "Member profile not found")
    return {"available_today": member_available_today(profile), "available_hours_per_day": profile.available_hours_per_day, "capacity_per_day": profile.capacity_per_day, "availability_date": profile.availability_date.isoformat() if profile.availability_date else None}


@app.patch(settings.api_v1_prefix + "/members/me/availability")
def update_my_availability(payload: MemberUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles("member"))):
    if payload.available_today is None or payload.model_fields_set != {"available_today"}:
        raise HTTPException(422, "Provide only the available_today field")
    profile = db.scalar(select(MemberProfile).where(MemberProfile.user_id == user.id, MemberProfile.group_id == user.group_id))
    if not profile:
        raise HTTPException(404, "Member profile not found")
    profile.available_today = payload.available_today
    profile.availability_date = business_today()
    log_audit(db, user, "member.availability_updated", "member_profile", profile.id, {"available_today": profile.available_today})
    db.commit()
    return {"available_today": member_available_today(profile), "availability_date": profile.availability_date.isoformat() if profile.availability_date else None}


@app.get(settings.api_v1_prefix + "/templates")
def list_templates(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(ProductTemplate).where(ProductTemplate.organization_id == user.organization_id, ProductTemplate.is_active.is_(True))).all()
    results = []
    for t in rows:
        version_row = db.scalar(select(ProductTemplateVersion).where(ProductTemplateVersion.template_id == t.id).order_by(desc(ProductTemplateVersion.version)))
        schema = version_row.schema_json if version_row else {"unit": t.unit, "operations": t.operations, "materials": t.materials, "qc_checks": t.qc_checks, "instructions": t.instructions}
        results.append({"id": t.id, "name": t.name, "category": t.category, "unit": schema.get("unit", t.unit),
                        "version": version_row.version if version_row else t.version, "version_id": version_row.id if version_row else None,
                        "operations": schema.get("operations", []), "materials": schema.get("materials", []),
                        "qc_checks": schema.get("qc_checks", []), "instructions": schema.get("instructions", {})})
    return results


@app.post(settings.api_v1_prefix + "/templates")
def create_template(payload: TemplateCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    issues = validate_template_schema(payload.model_dump())
    if issues:
        raise HTTPException(422, {"message": "Template is not valid", "issues": issues})
    template = ProductTemplate(organization_id=user.organization_id, name=payload.name, category=payload.category, unit=payload.unit,
                               operations=payload.operations, materials=payload.materials, qc_checks=payload.qc_checks, instructions=payload.instructions)
    db.add(template)
    db.flush()
    template_version = ProductTemplateVersion(
        template_id=template.id, version=1, created_by=user.id,
        schema_json={"unit": template.unit, "operations": template.operations, "materials": template.materials,
                     "qc_checks": template.qc_checks, "instructions": template.instructions},
    )
    db.add(template_version)
    log_audit(db, user, "template.created", "product_template", template.id, {"name": template.name, "version": 1})
    db.commit()
    return {"id": template.id, "name": template.name, "version": 1, "version_id": template_version.id}


@app.get(settings.api_v1_prefix + "/product-categories")
def product_categories(user: User = Depends(get_current_user)):
    return [
        {"key": "food", "name": "Food processing", "materials": "Ingredients, recipes, packaging", "checks": "Batch, hygiene, seal, expiry"},
        {"key": "textile", "name": "Textiles & garments", "materials": "Fabric, thread, trims", "checks": "Measurements, stitching, finishing"},
        {"key": "handicraft", "name": "Handicrafts", "materials": "Raw materials, components, designs", "checks": "Dimensions, finish, structural integrity"},
        {"key": "other", "name": "Other enterprise", "materials": "Custom materials and BOM", "checks": "Template-defined checkpoints"},
    ]


@app.get(settings.api_v1_prefix + "/templates/{template_id}")
def get_template(template_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    template = db.get(ProductTemplate, template_id)
    if not template or template.organization_id != user.organization_id:
        raise HTTPException(404, "Product template not found")
    versions = db.scalars(select(ProductTemplateVersion).where(ProductTemplateVersion.template_id == template.id).order_by(desc(ProductTemplateVersion.version))).all()
    return {"id": template.id, "name": template.name, "category": template.category, "versions": [
        {"id": v.id, "version": v.version, "schema": v.schema_json, "created_at": v.created_at.isoformat()} for v in versions
    ]}


@app.post(settings.api_v1_prefix + "/templates/{template_id}/versions", status_code=201)
def create_template_version(template_id: str, payload: TemplateVersionCreate, db: Session = Depends(get_db),
                           user: User = Depends(require_roles("leader", "group_admin"))):
    template = db.get(ProductTemplate, template_id)
    if not template or template.organization_id != user.organization_id:
        raise HTTPException(404, "Product template not found")
    schema = payload.model_dump()
    issues = validate_template_schema(schema)
    if issues:
        raise HTTPException(422, {"message": "Template is not valid", "issues": issues})
    version_number = int(template.version or 1) + 1
    version_row = ProductTemplateVersion(template_id=template.id, version=version_number, schema_json=schema, created_by=user.id)
    template.version = version_number
    template.unit = payload.unit
    template.operations = payload.operations
    template.materials = payload.materials
    template.qc_checks = payload.qc_checks
    template.instructions = payload.instructions
    db.add(version_row)
    log_audit(db, user, "template.version_created", "product_template", template.id, {"version": version_number})
    db.commit()
    return {"id": version_row.id, "template_id": template.id, "version": version_number, "schema": schema}


def validate_template_schema(schema: dict) -> list[str]:
    issues = []
    operations = schema.get("operations", [])
    if not operations:
        issues.append("At least one production operation is required.")
    for index, operation in enumerate(operations):
        name = operation.get("name") or operation.get("operation")
        if not name:
            issues.append(f"Operation {index + 1} needs a name.")
        if int(operation.get("rate_paise", 0) or 0) <= 0:
            issues.append(f"Operation {index + 1} needs a positive agreed labour rate in paise.")
    for index, material in enumerate(schema.get("materials", [])):
        if not material.get("name"):
            issues.append(f"Material {index + 1} needs a name.")
    for index, check in enumerate(schema.get("qc_checks", [])):
        if not (check.get("name") or check.get("description")):
            issues.append(f"Quality check {index + 1} needs a name or description.")
    return issues


@app.post(settings.api_v1_prefix + "/templates/{template_id}/validate")
def validate_template(template_id: str, payload: TemplateVersionCreate, db: Session = Depends(get_db),
                      user: User = Depends(require_roles("leader", "group_admin"))):
    template = db.get(ProductTemplate, template_id)
    if not template or template.organization_id != user.organization_id:
        raise HTTPException(404, "Product template not found")
    schema = payload.model_dump()
    issues = validate_template_schema(schema)
    return {"valid": not issues, "issues": issues, "normalized_schema": schema}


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
        snapshot = db.get(ProductTemplateVersion, o.template_version_id) if o.template_version_id else None
        template_schema = snapshot.schema_json if snapshot else ({"operations": template.operations} if template else {})
        operations = [str(op.get("name") or op.get("operation") or "") for op in template_schema.get("operations", [])]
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
    template_version = None
    if payload.template_id:
        template = db.get(ProductTemplate, payload.template_id)
        if not template or template.organization_id != user.organization_id:
            raise HTTPException(404, "Product template not found")
        template_version = db.scalar(select(ProductTemplateVersion).where(ProductTemplateVersion.template_id == template.id).order_by(desc(ProductTemplateVersion.version)))
    buyer = db.scalar(select(Buyer).where(Buyer.organization_id == user.organization_id, Buyer.name == payload.buyer_name))
    if not buyer:
        buyer = Buyer(organization_id=user.organization_id, name=payload.buyer_name, verified=False)
        db.add(buyer)
        db.flush()
    order = Order(organization_id=user.organization_id, group_id=user.group_id, buyer_id=buyer.id, template_id=payload.template_id,
                  template_version_id=template_version.id if template_version else None,
                  order_code="SS-" + uuid4().hex[:8].upper(), product_name=payload.product_name, category=payload.category,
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


def _group_member_workload(db: Session, group_id: str, exclude_order_id: str | None = None) -> dict[str, dict[str, float]]:
    """Return approved, member-accepted outstanding work by member.

    For hour-based members, remaining task quantities are converted to minutes
    using the task's immutable order-template snapshot. For unit-capacity
    members, outstanding units are tracked separately.
    """
    query = select(ProductionTask, Order).join(Order, Order.id == ProductionTask.order_id).where(
        ProductionTask.group_id == group_id,
        ProductionTask.approval_status == "approved",
        ProductionTask.member_accepted.is_(True),
        ProductionTask.status.in_(["accepted", "in_progress", "rework_required", "submitted"]),
    )
    if exclude_order_id:
        query = query.where(ProductionTask.order_id != exclude_order_id)
    rows = db.execute(query).all()
    snapshots: dict[str, dict] = {}
    workload: dict[str, dict[str, float]] = {}
    for task, task_order in rows:
        remaining = max(0, int(task.planned_quantity or 0) - int(task.completed_quantity or 0))
        if remaining <= 0:
            continue
        member = workload.setdefault(task.assigned_user_id, {"committed_minutes": 0.0, "committed_work_units": 0.0})
        member["committed_work_units"] += remaining
        snapshot = snapshots.get(task_order.template_version_id or "")
        if snapshot is None and task_order.template_version_id:
            version_row = db.get(ProductTemplateVersion, task_order.template_version_id)
            snapshot = (version_row.schema_json if version_row else {}) or {}
            snapshots[task_order.template_version_id] = snapshot
        if not snapshot:
            template = db.get(ProductTemplate, task_order.template_id) if task_order.template_id else None
            snapshot = {"operations": template.operations if template else []}
        operation = next((item for item in snapshot.get("operations", [])
                          if str(item.get("name") or item.get("operation") or "").strip().lower() == task.operation.strip().lower()), {})
        minutes_per_unit = max(0.01, float(operation.get("minutes_per_unit", 1.0) or 1.0))
        member["committed_minutes"] += remaining * minutes_per_unit
    return workload


@app.post(settings.api_v1_prefix + "/orders/{order_id}/allocations/generate")
def generate_allocation(order_id: str, days_available: int = Query(..., ge=1, le=90), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "production_coordinator"))):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    if order.status not in ("accepted", "in_production"):
        raise HTTPException(409, "Accept the buyer quotation before preparing a production allocation")
    profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
    workload = _group_member_workload(db, order.group_id, exclude_order_id=order.id)
    members = [{"id": u.id, "full_name": u.full_name, "skills": p.skills or [], "skill_levels": p.skill_levels or {},
                "preferred_work": p.preferred_work or [], "capacity_per_day": p.capacity_per_day,
                "available_hours_per_day": p.available_hours_per_day,
                "committed_minutes": workload.get(u.id, {}).get("committed_minutes", 0),
                "committed_work_units": workload.get(u.id, {}).get("committed_work_units", 0),
                "verified_skills": p.verified_skills or [], "available_today": member_available_today(p)} for p, u in profiles]
    template = db.get(ProductTemplate, order.template_id) if order.template_id else None
    snapshot = db.get(ProductTemplateVersion, order.template_version_id) if order.template_version_id else None
    template_schema = snapshot.schema_json if snapshot else ({"operations": template.operations} if template else {})
    operations = template_schema.get("operations") or None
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


@app.get(settings.api_v1_prefix + "/suppliers")
def list_suppliers(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    rows = db.scalars(select(Supplier).where(Supplier.organization_id == user.organization_id, Supplier.is_active.is_(True)).order_by(Supplier.name)).all()
    return [{"id": row.id, "name": row.name, "contact_name": row.contact_name, "email": row.email, "phone": row.phone, "location": row.location} for row in rows]


@app.post(settings.api_v1_prefix + "/suppliers", status_code=201)
def create_supplier(payload: SupplierCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin"))):
    supplier = Supplier(organization_id=user.organization_id, **payload.model_dump())
    db.add(supplier)
    db.flush()
    log_audit(db, user, "supplier.created", "supplier", supplier.id, {"name": supplier.name})
    db.commit()
    return {"id": supplier.id, "name": supplier.name}


@app.get(settings.api_v1_prefix + "/suppliers/quotes")
def list_supplier_quotes(material: str | None = None, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    stmt = select(SupplierQuote, Supplier).join(Supplier, Supplier.id == SupplierQuote.supplier_id).where(SupplierQuote.group_id == user.group_id)
    if material:
        stmt = stmt.where(SupplierQuote.material_name.ilike(f"%{material[:100]}%"))
    rows = db.execute(stmt.order_by(SupplierQuote.material_name, SupplierQuote.unit_price_paise)).all()
    return [{"id": q.id, "supplier_id": q.supplier_id, "supplier_name": supplier.name, "material_name": q.material_name,
             "unit": q.unit, "unit_price_paise": q.unit_price_paise, "minimum_quantity": q.minimum_quantity,
             "lead_time_days": q.lead_time_days, "valid_until": q.valid_until.isoformat() if q.valid_until else None, "notes": q.notes}
            for q, supplier in rows]


@app.post(settings.api_v1_prefix + "/suppliers/quotes", status_code=201)
def create_supplier_quote(payload: SupplierQuoteCreate, db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer"))):
    supplier = db.get(Supplier, payload.supplier_id)
    if not supplier or supplier.organization_id != user.organization_id:
        raise HTTPException(404, "Supplier not found")
    quote = SupplierQuote(organization_id=user.organization_id, group_id=user.group_id, created_by=user.id, **payload.model_dump())
    db.add(quote)
    db.flush()
    log_audit(db, user, "supplier.quote_created", "supplier_quote", quote.id, {"material_name": quote.material_name, "unit_price_paise": quote.unit_price_paise})
    db.commit()
    return {"id": quote.id, "status": "recorded", "comparison_available": True}


@app.get(settings.api_v1_prefix + "/suppliers/compare")
def compare_supplier_quotes(material: str = Query(min_length=2, max_length=180), quantity: int = Query(default=1, ge=1, le=1000000),
                            db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator"))):
    rows = db.execute(select(SupplierQuote, Supplier).join(Supplier, Supplier.id == SupplierQuote.supplier_id).where(
        SupplierQuote.group_id == user.group_id, SupplierQuote.material_name.ilike(f"%{material}%"),
        SupplierQuote.minimum_quantity <= quantity, Supplier.is_active.is_(True)).order_by(SupplierQuote.unit_price_paise)).all()
    return {"material": material, "quantity": quantity, "quotes": [{"quote_id": q.id, "supplier": supplier.name,
        "unit_price_paise": q.unit_price_paise, "extended_price_paise": q.unit_price_paise * quantity,
        "unit": q.unit, "lead_time_days": q.lead_time_days, "valid_until": q.valid_until.isoformat() if q.valid_until else None}
        for q, supplier in rows], "note": "Comparison is advisory. Confirm supplier terms and availability before purchase."}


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
def earnings(member_id: str | None = None, db: Session = Depends(get_db), user: User = Depends(require_roles("member", "leader", "treasurer", "group_admin"))):
    """Members receive their own passbook; group managers receive the group ledger."""
    if user.role == "member":
        target_id = member_id or user.id
        if target_id != user.id:
            raise HTTPException(403, "Members can only view their own earnings")
        target = user
        member_ids = [user.id]
        member_names = {user.id: user.full_name}
    else:
        if member_id:
            target = db.get(User, member_id)
            if not target or target.group_id != user.group_id or target.role != "member":
                raise HTTPException(404, "Member not found")
            member_ids = [target.id]
            member_names = {target.id: target.full_name}
        else:
            members = db.scalars(select(User).where(User.group_id == user.group_id, User.role == "member").order_by(User.full_name)).all()
            member_ids = [member.id for member in members]
            member_names = {member.id: member.full_name for member in members}
            target = None
    if not member_ids:
        return {"scope": "group", "member": None, "total_earned_paise": 0, "total_paid_paise": 0,
                "pending_paise": 0, "total_earned_rupees": 0, "total_paid_rupees": 0,
                "pending_rupees": 0, "entries": []}
    rows = db.scalars(select(LedgerEntry).where(LedgerEntry.member_id.in_(member_ids)).order_by(desc(LedgerEntry.created_at))).all()
    earned = sum(x.amount_paise for x in rows if x.entry_type in ("earned", "adjustment"))
    paid = abs(sum(x.amount_paise for x in rows if x.entry_type == "payout"))
    return {"scope": "member" if user.role == "member" or member_id else "group",
            "member": ({"id": target.id, "name": target.full_name, "language": target.preferred_language} if target else None),
            "total_earned_paise": earned, "total_paid_paise": paid, "pending_paise": max(0, earned - paid),
            "total_earned_rupees": money_rupees(earned), "total_paid_rupees": money_rupees(paid), "pending_rupees": money_rupees(max(0, earned - paid)),
            "entries": [{"id": x.id, "member_id": x.member_id, "member_name": member_names.get(x.member_id, "Group member"),
                         "order_id": x.order_id, "task_id": x.task_id, "type": x.entry_type,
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
def rescue_simulate(order_id: str, days_remaining: int = Query(..., ge=1, le=60), db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "production_coordinator"))):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    require_same_group(user, order.group_id)
    tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
    profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
    members = [{"id": u.id, "full_name": u.full_name, "capacity_per_day": p.capacity_per_day, "available_today": member_available_today(p)} for p, u in profiles]
    result = calculate_rescue_plan([{"id": t.id, "operation": t.operation, "planned_quantity": t.planned_quantity, "completed_quantity": t.completed_quantity} for t in tasks], members, days_remaining)
    result["order_code"] = order.order_code
    result["disclaimer"] = "Simulation only. No tasks are reassigned until the member and authorised leader approve." 
    return result


@app.post(settings.api_v1_prefix + "/agents/order-intake/inspect-file")
def agent_order_file_intake(payload: OrderFileExtractRequest, db: Session = Depends(get_db),
                            user: User = Depends(require_roles("leader", "group_admin", "buyer"))):
    """Extract a draft from a private order image or text-based PDF; never accept it."""
    record = db.get(StoredFile, payload.file_id)
    if not record or record.group_id != user.group_id or record.entity_type != "order":
        raise HTTPException(404, "Order document not found")
    try:
        content = read_private_object(record.storage_name)
        if record.content_type.startswith("image/"):
            raw = analyze_image_json(
                image_bytes=content, content_type=record.content_type,
                system=("You are SakhiSarthi Order Intelligence. Extract only fields visible or explicitly stated. "
                        "Never guess quantity, buyer, price, deadline, material or size. Return JSON with "
                        "product_name, buyer_name, quantity, unit, deadline, category, specifications, missing_fields, "
                        "extraction_notes. This is a draft only; do not accept orders or commit prices."),
                prompt="Read this buyer order image and return the structured draft as JSON. Leave unknown values null.",
                max_tokens=900,
            )
            from app.agents.llm import OrderDraft
            draft = OrderDraft.model_validate(raw).model_dump()
            provider = "amazon_bedrock_vision"
        elif record.content_type == "application/pdf":
            try:
                from pypdf import PdfReader
                reader = PdfReader(io.BytesIO(content))
                extracted = "\n".join(page.extract_text() or "" for page in reader.pages[:20]).strip()
            except Exception as exc:
                raise HTTPException(422, "The PDF could not be read. Upload a clear image or a text-based PDF.") from exc
            if not extracted:
                raise HTTPException(422, "No selectable text was found in this PDF. Scanned PDFs need to be uploaded as page images for visual review.")
            from app.agents.llm import extract_order_draft
            draft = extract_order_draft(extracted) or run_workflow("order_intake", {"text": extracted}).get("order_intelligence", {})
            provider = active_ai_provider() if draft.get("extraction_provider") != "rules_fallback" else "rules_fallback"
        else:
            raise HTTPException(415, "Order intelligence accepts JPEG, PNG, WebP images or PDF documents")
    except BedrockNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, f"Order document extraction failed safely: {type(exc).__name__}")
    missing = draft.get("missing_fields") or [key for key in ("product_name", "quantity", "buyer_name", "deadline") if not draft.get(key)]
    draft["missing_fields"] = missing
    draft["status"] = "needs_clarification" if missing else "ready_for_leader_review"
    draft["approval_required"] = True
    draft["order_accepted"] = False
    draft["source_file_id"] = record.id
    run = AgentRun(organization_id=user.organization_id, group_id=user.group_id, requested_by=user.id,
                   workflow="order_intake_file", thread_id=uuid4().hex,
                   input_data={"file_id": record.id, "content_type": record.content_type},
                   output_data=draft, agent_trace=[{"agent": "Order Intelligence Agent", "version": AGENT_CATALOG["order_intelligence"]["version"],
                       "provider": provider, "human_approval_required": True}], status="completed")
    db.add(run)
    log_audit(db, user, "agent.order_document_extracted", "stored_file", record.id,
              {"agent_run_id": run.id, "status": draft["status"], "accepted": False})
    db.commit()
    draft["run_id"] = run.id
    draft["provider"] = provider
    return draft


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
        data.setdefault("category", order.category)
        data.setdefault("unit", order.unit)
        data.setdefault("deadline", order.deadline.isoformat() if order.deadline else None)
        data.setdefault("specifications", order.specifications or {})
        buyer = db.get(Buyer, order.buyer_id) if order.buyer_id else None
        if buyer:
            data.setdefault("buyer_name", buyer.name)
        if order.cost_breakdown:
            data.setdefault("costing", order.cost_breakdown)
        if order.template_id:
            template = db.get(ProductTemplate, order.template_id)
            if template:
                # Use the immutable version accepted with this order, never a
                # later template edit that could silently change the contract.
                snapshot = db.get(ProductTemplateVersion, order.template_version_id) if order.template_version_id else None
                schema = snapshot.schema_json if snapshot else {
                    "operations": template.operations, "materials": template.materials,
                    "qc_checks": template.qc_checks, "instructions": template.instructions,
                }
                data.setdefault("operations", schema.get("operations", []))
                data.setdefault("materials", schema.get("materials", []))
                data.setdefault("template_qc_checks", schema.get("qc_checks", []))
                data.setdefault("template_version", snapshot.version if snapshot else template.version)
        profiles = db.execute(select(MemberProfile, User).join(User, User.id == MemberProfile.user_id).where(MemberProfile.group_id == order.group_id, User.role == "member")).all()
        workload = _group_member_workload(db, order.group_id, exclude_order_id=order.id)
        data.setdefault("members", [{"id": u.id, "full_name": u.full_name, "skills": p.skills, "skill_levels": p.skill_levels,
                                      "verified_skills": p.verified_skills, "preferred_work": p.preferred_work,
                                      "capacity_per_day": p.capacity_per_day, "available_hours_per_day": p.available_hours_per_day,
                                      "committed_minutes": workload.get(u.id, {}).get("committed_minutes", 0),
                                      "committed_work_units": workload.get(u.id, {}).get("committed_work_units", 0),
                                      "available_today": member_available_today(p)} for p, u in profiles])
        tasks = db.scalars(select(ProductionTask).where(ProductionTask.order_id == order.id)).all()
        data.setdefault("tasks", [{"id": t.id, "operation": t.operation, "planned_quantity": t.planned_quantity,
                                    "completed_quantity": t.completed_quantity, "accepted_quantity": t.accepted_quantity,
                                    "status": t.status} for t in tasks])
        inspections = db.scalars(select(QCInspection).where(QCInspection.order_id == order.id)).all()
        data.setdefault("checks", [{"status": row.result, "submitted_quantity": row.submitted_quantity,
                                     "accepted_quantity": row.accepted_quantity, "rejected_quantity": row.rejected_quantity,
                                     "issue": row.remarks or "Inspection record", "checklist": row.checklist}
                                    for row in inspections])
        if not data.get("earning_lines"):
            data["earning_lines"] = [{"task_id": task.id, "operation": task.operation,
                                      "accepted_quantity": int(task.accepted_quantity or 0),
                                      "rate_paise": int(task.rate_paise or 0), "adjustment_paise": 0}
                                     for task in tasks if int(task.accepted_quantity or 0) > 0]
        if order.status in ("draft", "quoted"):
            data.setdefault("order_status", order.status)
        supplier_rows = db.execute(select(SupplierQuote, Supplier).join(Supplier, Supplier.id == SupplierQuote.supplier_id).where(
            SupplierQuote.group_id == order.group_id, Supplier.is_active.is_(True))).all()
        data.setdefault("supplier_quotes", [{"supplier": supplier.name, "material": quote.material_name,
            "unit": quote.unit, "unit_price_paise": quote.unit_price_paise, "minimum_quantity": quote.minimum_quantity,
            "lead_time_days": quote.lead_time_days} for quote, supplier in supplier_rows])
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
            "execution_mode": "LangGraph six-agent orchestration; deterministic domain tools plus optional Amazon Bedrock reasoning; all consequential actions remain behind human approval gates."}


@app.get(settings.api_v1_prefix + "/agents/catalog")
def agent_catalog(user: User = Depends(get_current_user)):
    """Discover the six agents, their allowed analytical tools and human gates."""
    return {
        "provider": active_ai_provider(),
        "aws_region": settings.aws_region,
        "agents": [
            {"key": key, "name": value["name"], "version": value["version"],
             "purpose": value["purpose"], "allowed_tools": value["tools"],
             "forbidden_actions": value["forbidden"], "human_approval_required": True}
            for key, value in AGENT_CATALOG.items()
        ],
        "governance": {"agents_can_write_business_records": False, "agents_can_move_money": False,
                       "financial_calculations": "deterministic integer-paise engine",
                       "allocation": "deterministic skill/capacity optimizer with leader and member approval",
                       "quality_acceptance": "authorised human inspector only"},
    }


@app.post(settings.api_v1_prefix + "/agents/quality/inspect-image")
def agent_quality_image_review(payload: QualityEvidenceReviewRequest, db: Session = Depends(get_db),
                                user: User = Depends(require_roles("leader", "group_admin", "production_coordinator", "inspector"))):
    """Use Bedrock vision to flag suspected defects; human QC review remains mandatory."""
    record = db.get(StoredFile, payload.file_id)
    if not record or record.group_id != user.group_id:
        raise HTTPException(404, "Quality evidence not found")
    if not record.content_type.startswith("image/"):
        raise HTTPException(415, "Visual quality review requires a JPEG, PNG or WebP image")
    if record.entity_type not in ("task", "inspection"):
        raise HTTPException(422, "Attach quality evidence to a task or inspection before reviewing it")
    order_context = {}
    if payload.order_id:
        order = db.get(Order, payload.order_id)
        if not order or order.group_id != user.group_id:
            raise HTTPException(404, "Order not found")
        order_context = {"product": order.product_name, "category": order.category,
                         "specifications": order.specifications, "quantity": order.quantity, "unit": order.unit}
        if order.template_id:
            template = db.get(ProductTemplate, order.template_id)
            snapshot = db.get(ProductTemplateVersion, order.template_version_id) if order.template_version_id else None
            if template:
                schema = snapshot.schema_json if snapshot else {"qc_checks": template.qc_checks}
                order_context["template_quality_checks"] = schema.get("qc_checks", [])
    try:
        image_bytes = read_private_object(record.storage_name)
        result = analyze_image_json(
            image_bytes=image_bytes, content_type=record.content_type,
            system=("You are the SakhiSarthi Quality Assurance Agent. Inspect only visible evidence. "
                    "Do not infer hidden defects or claim certainty beyond the image. You must never accept, reject, "
                    "grade or approve a batch. Human inspection is mandatory. Return JSON with visual_observations "
                    "(array), suspected_defects (array of {issue, severity, evidence}), checklist_alignment (array), "
                    "limitations (array), confidence (low|medium|high), human_inspection_required (true)."),
            prompt=("Product context: " + payload.product_context + "\nOrder context: " +
                    __import__("json").dumps(order_context, ensure_ascii=False, default=str) +
                    "\nRequested checklist: " + __import__("json").dumps(payload.checklist, ensure_ascii=False) +
                    "\nReturn conservative observations as JSON. The image may not show all product surfaces."),
        )
    except BedrockNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Bedrock image review failed safely: {type(exc).__name__}")
    result["human_inspection_required"] = True
    result["decision"] = "not_decided"
    result["source_file_id"] = record.id
    run = AgentRun(organization_id=user.organization_id, group_id=user.group_id, requested_by=user.id,
                   workflow="quality_image_review", thread_id=uuid4().hex,
                   input_data={"file_id": record.id, "order_id": payload.order_id, "product_context": payload.product_context},
                   output_data=result, agent_trace=[{"agent": "Quality Assurance Agent", "provider": "amazon_bedrock",
                       "version": AGENT_CATALOG["quality"]["version"], "human_approval_required": True}], status="completed")
    db.add(run)
    log_audit(db, user, "agent.quality_image_reviewed", "stored_file", record.id,
              {"agent_run_id": run.id, "decision": "not_decided", "human_review_required": True})
    db.commit()
    result["run_id"] = run.id
    return result


@app.get(settings.api_v1_prefix + "/agents/runs")
def agent_runs(db: Session = Depends(get_db), user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    rows = db.scalars(select(AgentRun).where(AgentRun.group_id == group_scope(user)).order_by(desc(AgentRun.created_at)).limit(30)).all()
    return [{"id": r.id, "workflow": r.workflow, "status": r.status, "created_at": r.created_at.isoformat(), "trace": r.agent_trace} for r in rows]


@app.get(settings.api_v1_prefix + "/agents/runs/{run_id}")
def get_agent_run(run_id: str, db: Session = Depends(get_db),
                  user: User = Depends(require_roles("leader", "group_admin", "treasurer", "production_coordinator", "inspector"))):
    row = db.get(AgentRun, run_id)
    if not row or row.group_id != group_scope(user):
        raise HTTPException(404, "Agent run not found")
    return {"id": row.id, "workflow": row.workflow, "status": row.status,
            "created_at": row.created_at.isoformat(), "input": row.input_data,
            "result": row.output_data, "trace": row.agent_trace}


@app.post(settings.api_v1_prefix + "/assistant/chat")
def assistant_chat(payload: AssistantChatRequest, user: User = Depends(require_roles("leader", "member", "treasurer", "group_admin", "production_coordinator", "inspector"))):
    """Online conversational guidance through Bedrock; the assistant cannot write records or move money."""
    language_names = {"en": "English", "hi": "Hindi", "kn": "Kannada"}
    system = (
        "You are Sakhi, a respectful and practical helper for women who run or participate in Indian self help groups. "
        "Answer in the requested language using simple everyday words and short steps. "
        "Help with orders, assigned work, fair allocation, quality checks, availability, earnings and using SakhiSarthi. "
        "Never invent a balance, work assignment, rate, payment, buyer or deadline. "
        "Never claim to approve an order, change a record, transfer money or contact anyone. "
        "For a live record change, direct the user to their group leader or the relevant screen. "
        "Return only JSON with a single string field named reply."
    )
    prompt = json.dumps({"language": language_names[payload.language], "user_role": user.role,
                         "question": payload.message.strip()}, ensure_ascii=False)
    try:
        result = converse_json(system=system, prompt=prompt, max_tokens=450, temperature=0.2)
        reply = str(result.get("reply", "")).strip()
        if not reply:
            raise BedrockResponseError("Amazon Bedrock returned an empty reply.")
        return {"reply": reply[:2200], "provider": "amazon_bedrock", "mode": "online"}
    except BedrockNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except BedrockResponseError as exc:
        raise HTTPException(502, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Sakhi help could not reach Amazon Bedrock: {type(exc).__name__}")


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


@app.post(settings.api_v1_prefix + "/voice/transcriptions")
async def create_voice_transcription(
    file: UploadFile = File(...),
    language_code: str = Form(...),
    user: User = Depends(get_current_user),
):
    """Upload a member recording to private S3 and transcribe through Amazon Transcribe."""
    if not user.group_id:
        raise HTTPException(403, "Join an SHG workspace before submitting a voice update.")
    maximum = settings.max_upload_mb * 1024 * 1024
    audio = await file.read(maximum + 1)
    if not audio:
        raise HTTPException(400, "The audio recording is empty.")
    if len(audio) > maximum:
        raise HTTPException(413, f"Audio must be smaller than {settings.max_upload_mb} MB.")
    try:
        return start_transcription(group_id=user.group_id, audio=audio,
                                   content_type=file.content_type or "audio/webm", language_code=language_code)
    except VoiceServiceNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except VoiceLanguageNotSupported as exc:
        raise HTTPException(415, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Amazon Transcribe could not start the job: {type(exc).__name__}")


@app.get(settings.api_v1_prefix + "/voice/transcriptions/{job_name}")
def read_voice_transcription(job_name: str, user: User = Depends(get_current_user)):
    if not user.group_id:
        raise HTTPException(403, "Join an SHG workspace before checking a voice update.")
    try:
        return get_transcription(group_id=user.group_id, job_name=job_name)
    except VoiceJobNotFound as exc:
        raise HTTPException(404, str(exc))
    except VoiceServiceNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Amazon Transcribe status could not be read: {type(exc).__name__}")


@app.post(settings.api_v1_prefix + "/voice/speech")
def create_voice_speech(payload: SpeechSynthesisRequest, user: User = Depends(get_current_user)):
    try:
        audio = synthesize_speech(text=payload.text, language_code=payload.language_code)
        return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "private, no-store"})
    except VoiceServiceNotConfigured as exc:
        raise HTTPException(503, str(exc))
    except VoiceLanguageNotSupported as exc:
        raise HTTPException(415, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Amazon Polly could not synthesize speech: {type(exc).__name__}")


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
    storage_name = f"{user.organization_id[:8]}/{user.group_id[:8]}/{uuid4().hex}{suffix}"
    try:
        store_private_object(key=storage_name, content=content, content_type=content_type)
    except Exception as exc:
        raise HTTPException(503, f"Private file storage is unavailable: {type(exc).__name__}")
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
    safe_name = record.original_name.replace('"', "")
    disposition = "inline" if record.content_type.startswith("image/") else "attachment"
    try:
        return StreamingResponse(
            iter_private_object(record.storage_name), media_type=record.content_type,
            headers={"Content-Disposition": f'{disposition}; filename="{safe_name}"',
                     "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
        )
    except FileNotFoundError:
        raise HTTPException(404, "File is unavailable")
    except Exception as exc:
        raise HTTPException(503, f"Private file storage is unavailable: {type(exc).__name__}")


@app.get(settings.api_v1_prefix + "/public-data/status")
def public_data(user: User = Depends(get_current_user)):
    return public_data_status()


@app.get(settings.api_v1_prefix + "/public-data/state-enterprises")
def state_enterprises(user: User = Depends(get_current_user)):
    """Read-only state/UT aggregate extracted from the public PIB annexure."""
    return public_state_enterprises()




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
    logging.getLogger("sakhisarthi").exception("Unhandled API exception", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred", "request_path": request.url.path})

