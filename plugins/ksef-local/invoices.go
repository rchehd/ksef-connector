package main

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"
	_ "time/tzdata"
)

const pageSize = 20

var warsaw, warsawErr = time.LoadLocation("Europe/Warsaw")

type invoiceMetadata struct {
	KsefNumber           string      `json:"ksefNumber,omitempty"`
	InvoiceNumber        string      `json:"invoiceNumber,omitempty"`
	IssueDate            string      `json:"issueDate,omitempty"`
	PermanentStorageDate string      `json:"permanentStorageDate,omitempty"`
	NetAmount            json.Number `json:"netAmount,omitempty"`
	GrossAmount          json.Number `json:"grossAmount,omitempty"`
	VATAmount            json.Number `json:"vatAmount,omitempty"`
	Currency             string      `json:"currency,omitempty"`
	Seller               struct {
		Name string `json:"name"`
	} `json:"seller"`
	Buyer struct {
		Name string `json:"name"`
	} `json:"buyer"`
}

type invoiceSummary struct {
	KsefNumber           string   `json:"ksefNumber,omitempty"`
	InvoiceNumber        string   `json:"invoiceNumber,omitempty"`
	IssueDate            string   `json:"issueDate,omitempty"`
	PermanentStorageDate string   `json:"permanentStorageDate,omitempty"`
	NetAmount            string   `json:"netAmount,omitempty"`
	GrossAmount          string   `json:"grossAmount,omitempty"`
	VATAmount            string   `json:"vatAmount,omitempty"`
	Currency             string   `json:"currency,omitempty"`
	Seller               string   `json:"seller,omitempty"`
	Buyer                string   `json:"buyer,omitempty"`
	DueDates             []string `json:"dueDates,omitempty"`
}

type metadataPage struct {
	Invoices    []invoiceMetadata `json:"invoices"`
	HasMore     bool              `json:"hasMore"`
	IsTruncated bool              `json:"isTruncated"`
}

func (c *ksefClient) invoicePage(ctx context.Context, subject string, start, end time.Time, page int) (metadataPage, error) {
	var result metadataPage
	body, err := json.Marshal(map[string]any{
		"subjectType": subject,
		"dateRange":   map[string]any{"dateType": "Issue", "from": start.UTC(), "to": end.UTC()},
	})
	if err != nil {
		return result, errUnexpected
	}
	path := fmt.Sprintf("invoices/query/metadata?pageOffset=%d&pageSize=%d&sortOrder=Desc", page, pageSize)
	data, err := c.invoiceRequest(ctx, http.MethodPost, path, "application/json", "application/json", body)
	if err != nil {
		return result, err
	}
	if json.Unmarshal(data, &result) != nil || result.Invoices == nil {
		return result, errUnexpected
	}
	return result, nil
}

func issueRange(startDate, endDate string, now time.Time) (time.Time, time.Time, error) {
	if warsawErr != nil {
		return time.Time{}, time.Time{}, errors.New("The Warsaw time zone is unavailable.")
	}
	start, errStart := time.ParseInLocation(time.DateOnly, startDate, warsaw)
	end, errEnd := time.ParseInLocation(time.DateOnly, endDate, warsaw)
	if errStart != nil || errEnd != nil || end.Before(start) || start.After(now) || !end.Before(start.AddDate(0, 0, 100)) {
		return time.Time{}, time.Time{}, errors.New("Choose a date range of up to 100 days that starts today or earlier. Use YYYY-MM-DD dates.")
	}
	end = end.AddDate(0, 0, 1).Add(-time.Microsecond)
	if end.After(now) {
		end = now
	}
	if end.Sub(start) >= 100*24*time.Hour {
		return time.Time{}, time.Time{}, errors.New("Choose a slightly shorter date range around the time zone change.")
	}
	return start, end, nil
}

func (row invoiceMetadata) summary() invoiceSummary {
	return invoiceSummary{
		KsefNumber: row.KsefNumber, InvoiceNumber: row.InvoiceNumber,
		IssueDate: row.IssueDate, PermanentStorageDate: row.PermanentStorageDate,
		NetAmount: row.NetAmount.String(), GrossAmount: row.GrossAmount.String(), VATAmount: row.VATAmount.String(),
		Currency: row.Currency, Seller: row.Seller.Name, Buyer: row.Buyer.Name,
	}
}

func (c *ksefClient) invoiceDetails(ctx context.Context, number string) (invoiceSummary, error) {
	if !ksefNumberPattern.MatchString(number) {
		return invoiceSummary{}, errors.New("Enter a valid KSeF reference number from the invoice list.")
	}
	data, err := c.invoiceRequest(ctx, http.MethodGet, "invoices/ksef/"+number, "", "application/xml", nil)
	if err != nil {
		return invoiceSummary{}, err
	}
	return readInvoiceXML(data, number)
}

func readInvoiceXML(data []byte, number string) (invoiceSummary, error) {
	var doc struct {
		Invoice *struct {
			Number   string   `xml:"P_2"`
			Issue    string   `xml:"P_1"`
			Total    string   `xml:"P_15"`
			Currency string   `xml:"KodWaluty"`
			DueDates []string `xml:"Platnosc>TerminPlatnosci>Termin"`
		} `xml:"Fa"`
		Seller string `xml:"Podmiot1>DaneIdentyfikacyjne>Nazwa"`
		Buyer  string `xml:"Podmiot2>DaneIdentyfikacyjne>Nazwa"`
	}
	if bytes.Contains(data, []byte("<!DOCTYPE")) || xml.Unmarshal(data, &doc) != nil {
		return invoiceSummary{}, errors.New("KSeF returned invalid or unsupported invoice XML.")
	}
	if doc.Invoice == nil {
		return invoiceSummary{}, errors.New("Detailed reads currently support structured VAT invoices (FA). Use the invoice list for other formats.")
	}
	dates := slices.DeleteFunc(doc.Invoice.DueDates, func(s string) bool { return s == "" })
	slices.Sort(dates)
	return invoiceSummary{
		KsefNumber: number, InvoiceNumber: doc.Invoice.Number, IssueDate: doc.Invoice.Issue,
		GrossAmount: doc.Invoice.Total, Currency: doc.Invoice.Currency, Seller: doc.Seller, Buyer: doc.Buyer,
		DueDates: slices.Compact(dates),
	}, nil
}
