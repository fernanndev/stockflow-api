from pydantic import BaseModel, Field

from app.schemas.variation import VariationResponse


class ConversionSuggestion(BaseModel):
    variation_id: int
    # the name typed by hand, for example "G Preta"
    name: str
    # the options the system recognized in the name (may be partial when matched is false)
    option_ids: list[int]
    # true when every word of the name was understood: the screen can pre-select it
    matched: bool


class ConversionItem(BaseModel):
    variation_id: int
    option_ids: list[int] = Field(min_length=1)


class VariationConvert(BaseModel):
    items: list[ConversionItem] = Field(min_length=1)


class ConversionResult(BaseModel):
    converted: int
    # every variation of the product after the conversion
    variations: list[VariationResponse]
