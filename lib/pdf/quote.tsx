import { Document, Page, Text, View } from "@react-pdf/renderer";

import { Address, LineItemsTable, Totals, styles, type LineItem } from "./shared";

export type QuotePdfData = {
  company: { name: string; gstin: string | null };
  contact: { name: string; organization: string | null; email: string | null; phone: string | null };
  quote: {
    quoteNumber: string;
    status: string;
    currency: string;
    subtotal: string;
    taxAmount: string;
    total: string;
    validUntil: Date | null;
    notes: string | null;
    termsText: string | null;
    createdAt: Date;
  };
  items: LineItem[];
};

export function QuotePdf(props: QuotePdfData): React.ReactElement {
  const { company, contact, quote, items } = props;
  return (
    <Document title={`Quote ${quote.quoteNumber}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brand}>{company.name}</Text>
            {company.gstin ? <Text style={{ fontSize: 9, color: "#666" }}>GSTIN: {company.gstin}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.docTitle}>Quote</Text>
            <Text style={{ fontSize: 9, color: "#666" }}>{quote.quoteNumber}</Text>
          </View>
        </View>

        <View style={styles.meta}>
          <Address
            label="Bill to"
            name={contact.name}
            org={contact.organization}
            email={contact.email}
            phone={contact.phone}
          />
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Issued</Text>
            <Text>{quote.createdAt.toLocaleDateString()}</Text>
            {quote.validUntil ? (
              <>
                <Text style={[styles.blockLabel, { marginTop: 6 }]}>Valid until</Text>
                <Text>{quote.validUntil.toLocaleDateString()}</Text>
              </>
            ) : null}
            <Text style={[styles.blockLabel, { marginTop: 6 }]}>Status</Text>
            <Text>{quote.status}</Text>
          </View>
        </View>

        <LineItemsTable items={items} currency={quote.currency} />
        <Totals
          currency={quote.currency}
          subtotal={quote.subtotal}
          taxAmount={quote.taxAmount}
          total={quote.total}
        />

        {quote.notes ? (
          <View style={styles.notes}>
            <Text style={styles.blockLabel}>Notes</Text>
            <Text>{quote.notes}</Text>
          </View>
        ) : null}

        {quote.termsText ? (
          <View style={styles.notes}>
            <Text style={styles.blockLabel}>Terms</Text>
            <Text>{quote.termsText}</Text>
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>{company.name}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
