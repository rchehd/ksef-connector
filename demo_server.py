import argparse
from typing import Literal, TypedDict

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


server = FastMCP(
    "KSeF Connector Demo",
    host="127.0.0.1",
    port=8085,
    stateless_http=True,
    json_response=True,
)


@server.tool(annotations=ToolAnnotations(readOnlyHint=True))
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the synthetic KSeF MCP server.")
    parser.add_argument(
        "--transport", choices=("stdio", "streamable-http"), default="streamable-http"
    )
    server.run(transport=parser.parse_args().transport)
