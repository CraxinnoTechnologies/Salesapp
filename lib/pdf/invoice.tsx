import { Document, Page, Text, View } from "@react-pdf/renderer";

import { Address, LineItemsTable, Totals, styles, type LineItem } from "./shared";

export type InvoicePdfData = {
  company: { name: string; gstin: string | null };
  contact: { name: string; organization: string | null; email: string | null; phone: string | null };
  invoice: {
    invoiceNumber: string;
    status: string;
    currency: string;
    subtotal: string;
    taxAmount: string;
    total: string;
    issuedAt: Date;
    dueDate: Date;
    paidAt: Date | null;
    paymentRef: string | null;
    notes: string | null;
  };
  items: LineItem[];
};

export function InvoicePdf(props: InvoicePdfData): React.ReactElement {
  const { company, contact, invoice, items } = props;
  return (
    <Document title={`Invoice ${invoice.invoiceNumber}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brand}>{company.name}</Text>
            {company.gstin ? <Text style={{ fontSize: 9, color: "#666" }}>GSTIN: {company.gstin}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.docTitle}>Invoice</Text>
            <Text style={{ fontSize: 9, color: "#666" }}>{invoice.invoiceNumber}</Text>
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
            <Text>{invoice.issuedAt.toLocaleDateString()}</Text>
            <Text style={[styles.blockLabel, { marginTop: 6 }]}>Due</Text>
            <Text>{invoice.dueDate.toLocaleDateString()}</Text>
            <Text style={[styles.blockLabel, { marginTop: 6 }]}>Status</Text>
            <Text>{invoice.status}</Text>
            {invoice.paidAt ? (
              <Text style={{ marginTop: 4, color: "#0a7c3e", fontSize: 9 }}>
                Paid on {invoice.paidAt.toLocaleDateString()}
              </Text>
            ) : null}
          </View>
        </View>

        <LineItemsTable items={items} currency={invoice.currency} />
        <Totals
          currency={invoice.currency}
          subtotal={invoice.subtotal}
          taxAmount={invoice.taxAmount}
          total={invoice.total}
        />

        {invoice.notes ? (
          <View style={styles.notes}>
            <Text style={styles.blockLabel}>Notes</Text>
            <Text>{invoice.notes}</Text>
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
