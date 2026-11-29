from pydantic import BaseModel, Field

from app.schemas.variation import VariationResponse


class GenerationType(BaseModel):
    type_id: int
    # the options of this type that apply to the product
    option_ids: list[int] = Field(min_length=1)


class VariationGenerate(BaseModel):
    types: list[GenerationType] = Field(min_length=1)


class PlannedVariation(BaseModel):
    name: str
    option_ids: list[int]
    # already exists in the product: it will be skipped, never recreated
    exists: bool


class GenerationPreview(BaseModel):
    total: int
    to_create: int
    existing: int
    # true when the empty "Padrão" variation would be removed to make room
    removes_default: bool
    variations: list[PlannedVariation]


class GenerationResult(BaseModel):
    created: int
    skipped: int
    removed_default: bool
    # every variation of the product after the generation
    variations: list[VariationResponse]
