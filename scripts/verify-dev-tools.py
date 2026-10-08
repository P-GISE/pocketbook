"""Exercise the configured stdio MCP servers without using a model API key."""

import asyncio
import json
from pathlib import Path
import tomllib

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]


async def verify_server(name, config):
    params = StdioServerParameters(
        command=config["command"], args=config["args"], cwd=str(ROOT)
    )
    async with stdio_client(params) as (reader, writer):
        async with ClientSession(reader, writer) as session:
            await session.initialize()
            tools = await session.list_tools()
            names = {tool.name for tool in tools.tools}
            if name == "headroom":
                assert {"headroom_compress", "headroom_retrieve", "headroom_stats"} <= names
                content = json.dumps([
                    {"id": i, "status": "ok", "message": "routine successful request"}
                    for i in range(250)
                ] + [{"id": 250, "status": "FATAL", "message": "database unavailable"}])
                result = await session.call_tool("headroom_compress", {"content": content})
                assert not result.isError, result
                payload = json.loads(result.content[0].text)
                assert payload["compressed_tokens"] < payload["original_tokens"], payload
                assert "FATAL" in payload["compressed"], payload
                original = await session.call_tool("headroom_retrieve", {"hash": payload["hash"]})
                assert not original.isError, original
                retrieved = json.loads(original.content[0].text)
                assert retrieved["original_content"] == content, "Retrieved content differs from input"
                print(f"headroom: compression and lossless retrieval verified ({payload['original_tokens']} -> {payload['compressed_tokens']} tokens)")
            else:
                assert "codegraph_explore" in names, names
                result = await session.call_tool("codegraph_explore", {
                    "query": "verify_server", "projectPath": str(ROOT)
                })
                assert not result.isError, result
                assert "verify_server" in "\n".join(item.text for item in result.content), result
                print("codegraph: indexed Python symbol lookup verified")


async def main():
    config = tomllib.loads((ROOT / ".codex/config.toml").read_text())
    for name, server in config["mcp_servers"].items():
        await asyncio.wait_for(verify_server(name, server), timeout=90)


if __name__ == "__main__":
    asyncio.run(main())
