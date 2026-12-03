from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator

from app.models.store import LoyaltyMode

# "#rrggbb" is the only color format the screens understand; stored in lowercase
HexColor = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$", to_lower=True)]


class StoreUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    primary_color: HexColor
    background_color: HexColor
    surface_color: HexColor

    model_config = {"str_strip_whitespace": True}


class StoreCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    model_config = {"str_strip_whitespace": True}


class StorePlanResponse(BaseModel):
    max_stores: int
    total_stores: int


class StoreResponse(BaseModel):
    id: int
    name: str
    primary_color: str
    background_color: str
    surface_color: str
    logo_url: str | None = None

    model_config = {"from_attributes": True}


class LoyaltyRules(BaseModel):
    enabled: bool
    mode: LoyaltyMode
    threshold: float = Field(gt=0, le=99_999_999)
    # only a suggestion for the seller; 0 means "do not suggest any value"
    percent: float = Field(ge=0, le=100)

    @model_validator(mode="after")
    def purchases_must_be_a_whole_number(self):
        # "3.5 purchases" make no sense; an amount in R$ can have cents
        if self.mode == LoyaltyMode.PURCHASES and self.threshold != int(self.threshold):
            raise ValueError("The number of purchases must be a whole number.")

        return self