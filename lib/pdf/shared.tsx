// React-PDF shared primitives. Used by quote.tsx + invoice.tsx so the two
// documents look like siblings. Modern-minimal aesthetic to match the app.

import { StyleSheet, Text, View } from "@react-pdf/renderer";

export const styles = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 48,
    paddingHorizontal: 48,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 32,
  },
  brand: {
    fontSize: 16,
    fontFamily: "Helvetica-Bold",
  },
  docTitle: {
    fontSize: 20,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 2,
  },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#eaeaea",
  },
  block: {
    flexDirection: "column",
    gap: 2,
  },
  blockLabel: {
    fontSize: 8,
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  table: {
    flexDirection: "column",
    marginTop: 8,
  },
  thead: {
    flexDirection: "row",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#333",
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  trow: {
    flexDirection: "row",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  col_desc: { flex: 5 },
  col_qty: { flex: 1, textAlign: "right" },
  col_unit: { flex: 1.5, textAlign: "right" },
  col_tax: { flex: 1, textAlign: "right" },
  col_total: { flex: 1.5, textAlign: "right" },
  totals: {
    marginTop: 16,
    alignSelf: "flex-end",
    width: 220,
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  grandTotal: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#333",
    fontFamily: "Helvetica-Bold",
    fontSize: 12,
  },
  notes: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    color: "#444",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 48,
    right: 48,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: "#888",
  },
});

export function Address({
  label,
  name,
  org,
  email,
  phone,
}: {
  label: string;
  name: string;
  org?: string | null;
  email?: string | null;
  phone?: string | null;
}) {
  return (
    <View style={styles.block}>
      <Text style={styles.blockLabel}>{label}</Text>
      <Text style={{ fontFamily: "Helvetica-Bold" }}>{name}</Text>
      {org ? <Text>{org}</Text> : null}
      {email ? <Text>{email}</Text> : null}
      {phone ? <Text>{phone}</Text> : null}
    </View>
  );
}

export type LineItem = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate: string;
  taxAmount: string;
  total: string;
};

export function LineItemsTable({
  items,
  currency,
}: {
  items: LineItem[];
  currency: string;
}) {
  return (
    <View style={styles.table}>
      <View style={styles.thead}>
        <Text style={styles.col_desc}>Description</Text>
        <Text style={styles.col_qty}>Qty</Text>
        <Text style={styles.col_unit}>Unit price</Text>
        <Text style={styles.col_tax}>Tax</Text>
        <Text style={styles.col_total}>Total</Text>
      </View>
      {items.map((item, idx) => (
        <View key={idx} style={styles.trow}>
          <Text style={styles.col_desc}>{item.description}</Text>
          <Text style={styles.col_qty}>{item.qty}</Text>
          <Text style={styles.col_unit}>
            {currency} {item.unitPrice}
          </Text>
          <Text style={styles.col_tax}>{item.taxRate}%</Text>
          <Text style={styles.col_total}>
            {currency} {item.total}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function Totals({
  currency,
  subtotal,
  taxAmount,
  total,
}: {
  currency: string;
  subtotal: string;
  taxAmount: string;
  total: string;
}) {
  return (
    <View style={styles.totals}>
      <View style={styles.totalsRow}>
        <Text>Subtotal</Text>
        <Text>
          {currency} {subtotal}
        </Text>
      </View>
      <View style={styles.totalsRow}>
        <Text>Tax</Text>
        <Text>
          {currency} {taxAmount}
        </Text>
      </View>
      <View style={[styles.totalsRow, styles.grandTotal]}>
        <Text>Total</Text>
        <Text>
          {currency} {total}
        </Text>
      </View>
    </View>
  );
}
