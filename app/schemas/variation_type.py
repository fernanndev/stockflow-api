from typing import Annotated

from pydantic import BaseModel, StringConstraints

# a type or option name: trimmed, 1 to 50 characters
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class OptionCreate(BaseModel):
    name: Label


class OptionUpdate(BaseModel):
    name: Label


class OptionOrder(BaseModel):
    # every option of the type, in the order they must appear
    option_ids: list[int]


class OptionResponse(BaseModel):
    id: int
    name: str
    position: int
    #  how many variations use this option (the screeb warbs before deleting one in use)
    usage_count: int

    model_config = {"from_attributes": True}


class VariationTypeCreate(BaseModel):
    name: Label
    # optional: the first options can be created together with the type
    options: list[Label] = []


class VariationTypeUpdate(BaseModel):
    name: Label


class VariationTypeResponse(BaseModel):
    id: int
    name: str
    usage_count: int
    options: list[OptionResponse]

    model_config = {"from_attributes": True}