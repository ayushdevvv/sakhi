"""Synthetic records used only by the isolated automated test suite."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.entities import (
    Organization, SHGGroup, User, MemberProfile, ProductTemplate, Buyer, Order,
    ProductionTask, InventoryItem, LedgerEntry,
)


def business_today():
    return datetime.now(timezone.utc).astimezone(ZoneInfo("Asia/Kolkata")).date()


def ensure_role_workspaces(db: Session, organization_id: str, group_id: str):
    """Ensure role identities exist inside the correct synthetic workspace."""
    buyer_name = "Aarohan Retail"
    buyer_email = "buyer@aarohanretail.invalid"
    federation_email = "federation@udaan.invalid"
    federation_name = "Udaan Federation Coordinator"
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


def seed_test_workspace(db: Session):
    """Create deterministic local test fixtures. Never called for production or public access."""
    leader_email = "leader@test.sakhisarthi.invalid"
    existing = db.scalar(select(User).where(User.email == leader_email))
    if existing:
        ensure_role_workspaces(db, existing.organization_id, existing.group_id)
        return
    org_name = "Udaan Federation"
    group_name = "Udaan Mahila Self Help Group"
    village_name = "Udaan Village"
    org = Organization(name=org_name, kind="federation", state="Uttar Pradesh", district="Barabanki")
    db.add(org)
    db.flush()
    group = SHGGroup(organization_id=org.id, name=group_name, village=village_name, block="Udaan Block", district="Barabanki", state="Uttar Pradesh", member_count=12, approval_quorum=2)
    db.add(group)
    db.flush()
    users: list[User] = []
    identity_domain = "test.sakhisarthi.invalid"
    buyer_email = "buyer@aarohanretail.invalid"
    federation_email = "federation@udaan.invalid"
    test_users = [
        (leader_email, "Uma Singh", "leader", "hi", "Leader@SakhiSarthi2026!"),
        (f"treasurer@{identity_domain}", "Group Treasurer", "treasurer", "hi", "Treasurer@2026!"),
        (f"member@{identity_domain}", "Sunita Devi", "member", "hi", "Member@SakhiSarthi2026!"),
        (f"inspector@{identity_domain}", "QC Inspector", "inspector", "hi", "Inspector@SakhiSarthi2026!"),
    ]
    for email, name, role, lang, password in test_users:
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
    buyer_name = "Aarohan Retail"
    federation_name = "Udaan Federation Coordinator"
    buyer = Buyer(organization_id=org.id, name=buyer_name, contact_name="Purchasing Desk", email=buyer_email, verified=False)
    db.add(buyer)
    db.flush()
    db.add(User(organization_id=org.id, group_id=group.id, email=buyer_email, full_name=buyer_name, role="buyer", preferred_language="en", password_hash=hash_password(secrets.token_urlsafe(32))))
    db.add(User(organization_id=org.id, group_id=group.id, email=federation_email, full_name=federation_name, role="federation_admin", preferred_language="hi", password_hash=hash_password(secrets.token_urlsafe(32))))
    order = Order(organization_id=org.id, group_id=group.id, buyer_id=buyer.id, template_id=template.id,
                  order_code="ORD-2401", product_name="Handmade cloth bags", category="textile", quantity=500, unit="bags",
                  deadline=datetime(2026, 12, 8, 18, 0, tzinfo=timezone.utc), status="in_production",
                  specifications={"material": "natural cotton", "print": "indigo", "dimensions": "buyer approved", "delivery_days": 10},
                  source="test_seed", allocation_approved=True, created_by=users[0].id)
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
    # A second order supports the order-intake integration tests.
    db.add(Order(organization_id=org.id, group_id=group.id, buyer_id=buyer.id, template_id=pouch_template.id,
                 order_code="ORD-2402", product_name="Embroidered pouches", category="handicraft", quantity=180, unit="pieces",
                 deadline=datetime(2026, 12, 16, 18, 0, tzinfo=timezone.utc), status="quoted",
                 specifications={"pattern": "floral", "lining": "cotton"}, source="test_seed", created_by=users[0].id))
    db.commit()


