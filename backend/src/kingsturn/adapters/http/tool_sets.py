"""The Tool sets for the Harness version form (#143): each set's name and its Tools."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http.dependencies import ToolServerDep
from kingsturn.application.tool_sets import OfferedToolSet, list_tool_sets

router = APIRouter(tags=["tool sets"])


class ToolResponse(BaseModel):
    """One Tool, named and described as the Model is told."""

    name: str
    description: str


class ToolSetResponse(BaseModel):
    """One Tool set a Harness version can name."""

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


@router.get("/tool-sets")
async def get_tool_sets(tool_server: ToolServerDep) -> list[ToolSetResponse]:
    """Every Tool set a Harness version can name, in ladder order, each with its Tools.

    The Tools are read from the MCP server a Game opens, so they are what a Model is offered.
    """
    return [ToolSetResponse.of(tool_set) for tool_set in await list_tool_sets(tool_server)]
