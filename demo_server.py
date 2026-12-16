import argparse
import json
from datetime import UTC, datetime
from typing import Literal, TypedDict
from uuid import uuid4

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations


class DemoInvoice(TypedDict):
    reference: str
    invoice_number: str
    supplier: str
    gross_amount: str
    currency: str
    issue_date: str
    due_date: str


class DemoInvoiceList(TypedDict):
    synthetic: Literal[True]
    invoices: list[DemoInvoice]


def ksef_list_demo_invoices() -> DemoInvoiceList:
    """List fictional incoming invoices for testing the MCP connection."""
    return {
        "synthetic": True,
        "invoices": [
            {
                "reference": "DEMO-KSEF-001",
                "invoice_number": "DEMO/2026/001",
                "supplier": "Example Supplier",
                "gross_amount": "123.00",
                "currency": "PLN",
                "issue_date": "2026-12-01",
                "due_date": "2026-12-31",
            }
        ],
    }


def create_server(host: str, port: int) -> FastMCP:
    server = FastMCP(
        "KSeF Connector Demo",
        host=host,
        port=port,
        stateless_http=True,
        json_response=True,
    )
    server.tool(annotations=ToolAnnotations(readOnlyHint=True))(ksef_list_demo_invoices)
    return server


def create_demo_event() -> dict[str, object]:
    invoice = ksef_list_demo_invoices()["invoices"][0]
    return {
        "eventId": f"demo-{uuid4()}",
        "name": "invoice.received",
        "timestamp": datetime.now(UTC).isoformat(),
        "data": {"synthetic": True, **invoice},
        "cursor": None,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the synthetic KSeF MCP server.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--transport", choices=("stdio", "streamable-http"), default="streamable-http"
    )
    mode.add_argument("--sample-event", action="store_true", help="Print a synthetic invoice event.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8085)
    args = parser.parse_args()
    if args.sample_event:
        print(json.dumps(create_demo_event(), indent=2))
    else:
        create_server(args.host, args.port).run(transport=args.transport)
