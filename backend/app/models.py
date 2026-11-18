from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, field_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class CourseCreate(StrictModel):
    name: str = Field(min_length=2, max_length=100)
    id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$")
    description: str = Field(default="", max_length=500)

    @field_validator("id")
    @classmethod
    def normalize_id(cls, value):
        return value.upper()


class Question(StrictModel):
    question: str = Field(min_length=5, max_length=500)
    options: list[str] = Field(min_length=4, max_length=4)
    correct_option_index: int = Field(ge=0, le=3)
    explanation: str = Field(min_length=3, max_length=1000)
    source_ref: str = Field(min_length=1, max_length=250)

    @field_validator("options")
    @classmethod
    def options_valid(cls, value):
        value = [s.strip() for s in value]
        if any(not s or len(s) > 500 for s in value) or len(set(value)) != 4:
            raise ValueError(
                "Provide four different, nonempty choices, each under 500 characters."
            )
        return value


class Quiz(StrictModel):
    questions: list[Question] = Field(min_length=1, max_length=10)


class Slide(StrictModel):
    title: str = Field(min_length=1, max_length=90)
    layout: Literal["title", "bullets", "steps", "quote"]
    bullets: list[str] = Field(min_length=1, max_length=3)
    narration: str = Field(min_length=5, max_length=900)
    source_ref: str = Field(min_length=1, max_length=250)

    @field_validator("bullets")
    @classmethod
    def bullets_valid(cls, value):
        if any(not b.strip() or len(b) > 160 for b in value):
            raise ValueError("Slide points must contain 1–160 characters.")
        return value


class Video(StrictModel):
    slides: list[Slide] = Field(min_length=1, max_length=8)


class Generate(StrictModel):
    kind: Literal["quiz", "video"]
    title: str = Field(min_length=2, max_length=100)
    source_ids: list[str] = Field(min_length=1, max_length=10)
    count: int = Field(default=5, ge=3, le=8)
    mode: Literal["demo", "gemini"] = "demo"


class ComponentEdit(StrictModel):
    title: str = Field(min_length=2, max_length=100)
    payload: dict
    version: int = Field(ge=1)


class Version(StrictModel):
    version: int = Field(ge=1)


class Attempt(StrictModel):
    answers: list[int] = Field(min_length=1, max_length=10)
    version: int = Field(ge=1)
