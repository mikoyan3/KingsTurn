"""The Tools and the presets for the Harness version form (#143, #220, ADR-0036)."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http.dependencies import ToolServerDep
from kingsturn.application.tool_sets import OfferedToolSet, list_tool_sets, list_tools
from kingsturn.domain.tools import SUBMIT_MOVE

router = APIRouter(tags=["tool sets"])


class ToolResponse(BaseModel):
    """One Tool, named and described as the Model is told."""

    name: str
    description: str


class OfferableToolResponse(ToolResponse):
    """One Tool a Harness version can offer."""

    always_offered: bool = Field(
        description="Whether every Harness version offers it: without it an Agent cannot play."
    )


class ToolSetResponse(BaseModel):
    """One preset: a named Tool set a Harness version can start from."""

    name: str
    tools: list[ToolResponse] = Field(
        description="The set's Tools, in the order the Model is offered them."
    )

    @classmethod
    def of(cls, tool_set: OfferedToolSet) -> "ToolSetResponse":
        return cls(
            name=tool_set.name,
            tools=[
                ToolResponse(name=tool.name, description=tool.description)
                for tool in tool_set.tools
            ],
        )


@router.get("/tools")
async def get_tools(tool_server: ToolServerDep) -> list[OfferableToolResponse]:
    """Every Tool a Harness version can offer, in the fixed order a Model is offered them.

    The Tools are read from the MCP server a Game opens, so they are what a Model is offered.
    """
    return [
        OfferableToolResponse(
            name=tool.name,
            description=tool.description,
            always_offered=tool.name == SUBMIT_MOVE,
        )
        for tool in await list_tools(tool_server)
    ]


@router.get("/tool-sets")
async def get_tool_sets(tool_server: ToolServerDep) -> list[ToolSetResponse]:
    """The presets in ladder order, each with its Tools (ADR-0009, ADR-0036).

    The Tools are read from the MCP server a Game opens, so they are what a Model is offered.
    """
    return [ToolSetResponse.of(tool_set) for tool_set in await list_tool_sets(tool_server)]
