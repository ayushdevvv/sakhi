from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Any

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class DemoLoginRequest(BaseModel):
    role: str = Field(pattern="^(leader|member)$")


class LanguagePreferenceUpdate(BaseModel):
    preferred_language: str = Field(pattern="^(en|hi|kn)$")


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    language: str = Field(default="en", pattern="^(en|hi|kn)$")


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=24)
    role: str = Field(default="member", pattern="^(leader|member)$")
    organization_name: str | None = Field(default=None, max_length=180)
    group_name: str | None = Field(default=None, max_length=180)
    state: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=100)
    preferred_language: str = Field(default="en", pattern="^(en|hi|kn)$")


class CommunityWorkSample(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    url: str = Field(min_length=8, max_length=1000)


class CommunityProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    bio: str | None = Field(default=None, max_length=1000)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=100)
    skills: list[str] | None = Field(default=None, max_length=30)
    work_samples: list[CommunityWorkSample] | None = Field(default=None, max_length=12)
    available_for_work: bool | None = None
    profile_visible: bool | None = None


class CommunityPostCreate(BaseModel):
    post_type: str = Field(pattern="^(work_showcase|available_for_work|hiring)$")
    title: str = Field(min_length=4, max_length=180)
    body: str = Field(min_length=8, max_length=2400)
    skills: list[str] = Field(default_factory=list, max_length=20)
    work_sample_url: str | None = Field(default=None, max_length=1000)


class CommunityApplicationCreate(BaseModel):
    message: str | None = Field(default=None, max_length=1000)


class CommunityApplicationUpdate(BaseModel):
    status: str = Field(pattern="^(reviewing|accepted|declined|withdrawn)$")

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    preferred_language: str
    group_id: str
    demo_mode: bool = False

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut

class MemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = None
    preferred_language: str = Field(pattern="^(en|hi|kn)$")
    member_code: str | None = None
    skills: list[str] = Field(default_factory=list)
    capacity_per_day: int = Field(ge=1, le=500)
    available_hours_per_day: int = Field(ge=1, le=12)

class MemberUpdate(BaseModel):
    available_today: bool | None = None
    capacity_per_day: int | None = Field(default=None, ge=1, le=500)
    available_hours_per_day: int | None = Field(default=None, ge=1, le=12)
    skills: list[str] | None = None
    preferred_work: list[str] | None = None
    preferred_language: str | None = Field(default=None, pattern="^(en|hi|kn)$")
    verified_skills: list[str] | None = None
    skill_levels: dict[str, int] | None = None

class TemplateCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(pattern="^(food|textile|handicraft|other)$")
    unit: str = Field(min_length=1, max_length=40)
    operations: list[dict[str, Any]] = Field(default_factory=list)
    materials: list[dict[str, Any]] = Field(default_factory=list)
    qc_checks: list[dict[str, Any]] = Field(default_factory=list)
    instructions: dict[str, Any] = Field(default_factory=dict)

class OrderCreate(BaseModel):
    buyer_name: str = Field(min_length=2, max_length=180)
    product_name: str = Field(min_length=2, max_length=180)
    category: str = Field(pattern="^(food|textile|handicraft|other)$")
    template_id: str | None = None
    quantity: int = Field(gt=0, le=1000000)
    unit: str = Field(min_length=1, max_length=40)
    deadline: datetime | None = None
    specifications: dict[str, Any] = Field(default_factory=dict)
    source: str = "manual"

class CostingRequest(BaseModel):
    materials_paise: int = Field(ge=0)
    labour_paise: int = Field(ge=0)
    packaging_paise: int = Field(ge=0)
    transport_paise: int = Field(ge=0)
    overheads_paise: int = Field(ge=0)
    wastage_paise: int = Field(ge=0)
    target_margin_bps: int = Field(ge=0, le=8000)

class ProgressUpdate(BaseModel):
    quantity: int = Field(gt=0, le=1000000)
    note: str | None = Field(default=None, max_length=1000)
    evidence_url: str | None = None
    mutation_id: str | None = None

class InspectionCreate(BaseModel):
    submitted_quantity: int = Field(gt=0)
    checklist: dict[str, Any] = Field(default_factory=dict)
    remarks: str | None = None
    evidence_url: str | None = None

class InspectionReview(BaseModel):
    accepted_quantity: int = Field(ge=0)
    rejected_quantity: int = Field(ge=0)
    result: str = Field(pattern="^(accepted|rework|rejected)$")
    remarks: str | None = None

class SettlementApproval(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    comments: str | None = None

class PaymentConfirmation(BaseModel):
    payment_reference: str = Field(min_length=4, max_length=160)
    payment_method: str = Field(pattern="^(upi|bank_transfer|cash|other)$")

class AgentRunRequest(BaseModel):
    workflow: str = Field(pattern="^(order_intake|costing|fairwork|production_rescue|quality_review|settlement_audit|full_order_review)$")
    order_id: str | None = None
    input_data: dict[str, Any] = Field(default_factory=dict)

class VoiceCommandRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    language: str = Field(default="hi", pattern="^(en|hi|kn)$")
    task_id: str | None = None

class SyncMutationIn(BaseModel):
    mutation_id: str = Field(min_length=8, max_length=64)
    mutation_type: str = Field(pattern="^(task_progress|task_blocker)$")
    entity_id: str
    payload: dict[str, Any]
    base_version: int | None = None

class InventoryMovementIn(BaseModel):
    item_id: str
    movement_type: str = Field(pattern="^(receive|issue|return|waste|adjustment)$")
    quantity_milli: int = Field(gt=0)
    reference: str | None = None
    notes: str | None = None

class BuyerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    contact_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    address: str | None = None


class MemberInvite(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = None
    preferred_language: str = Field(pattern="^(en|hi|kn)$")
    member_code: str | None = None
    skills: list[str] = Field(default_factory=list)
    capacity_per_day: int = Field(ge=1, le=500)
    available_hours_per_day: int = Field(ge=1, le=12)

class AcceptInvite(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=12, max_length=128)


class OnboardingRequestCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=24)
    requested_role: str = Field(pattern="^(leader|member|buyer|federation)$")
    organization_name: str | None = Field(default=None, max_length=180)
    group_name: str | None = Field(default=None, max_length=180)
    state: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=100)
    message: str | None = Field(default=None, max_length=1000)


class QualityEvidenceReviewRequest(BaseModel):
    file_id: str = Field(min_length=8, max_length=36)
    order_id: str | None = Field(default=None, max_length=36)
    product_context: str = Field(default="", max_length=1200)
    checklist: list[str] = Field(default_factory=list, max_length=40)


class TemplateVersionCreate(BaseModel):
    unit: str = Field(min_length=1, max_length=40)
    operations: list[dict[str, Any]] = Field(default_factory=list, max_length=80)
    materials: list[dict[str, Any]] = Field(default_factory=list, max_length=120)
    qc_checks: list[dict[str, Any]] = Field(default_factory=list, max_length=80)
    instructions: dict[str, Any] = Field(default_factory=dict)


class SupplierCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    contact_name: str | None = Field(default=None, max_length=140)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=24)
    location: str | None = Field(default=None, max_length=180)


class SupplierQuoteCreate(BaseModel):
    supplier_id: str
    material_name: str = Field(min_length=2, max_length=180)
    unit: str = Field(min_length=1, max_length=40)
    unit_price_paise: int = Field(gt=0, le=100_000_000_000)
    minimum_quantity: int = Field(ge=1, le=1_000_000)
    lead_time_days: int = Field(ge=0, le=365)
    valid_until: datetime | None = None
    notes: str | None = Field(default=None, max_length=1000)


class OrderFileExtractRequest(BaseModel):
    file_id: str = Field(min_length=1, max_length=36)


class SpeechSynthesisRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    language_code: str = Field(pattern="^(hi-IN|kn-IN|en-IN)$")
