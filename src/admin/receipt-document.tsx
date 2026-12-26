import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { AdminOrder } from "./order-data";

const styles = StyleSheet.create({
  page: { padding: 42, fontFamily: "Helvetica", fontSize: 9, color: "#171717", backgroundColor: "#ffffff" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 1, borderBottomColor: "#d9d9d9", paddingBottom: 18, marginBottom: 22 },
  brand: { fontSize: 19, letterSpacing: 3, fontFamily: "Helvetica-Bold" },
  eyebrow: { marginTop: 5, fontSize: 8, color: "#666666", letterSpacing: 1.5 },
  title: { fontSize: 17, fontFamily: "Helvetica-Bold", textAlign: "right" },
  muted: { color: "#666666", marginTop: 5 },
  sectionTitle: { fontSize: 8, letterSpacing: 1.2, color: "#666666", marginBottom: 8, textTransform: "uppercase" },
  info: { flexDirection: "row", justifyContent: "space-between", marginBottom: 28 },
  infoColumn: { width: "48%" },
  bold: { fontFamily: "Helvetica-Bold" },
  tableHead: { flexDirection: "row", backgroundColor: "#f1f1f1", paddingVertical: 9, paddingHorizontal: 8, fontSize: 7, color: "#555555", textTransform: "uppercase" },
  row: { flexDirection: "row", paddingHorizontal: 8, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#ececec", alignItems: "flex-start" },
  product: { width: "42%" },
  sku: { width: "17%", color: "#666666" },
  qty: { width: "10%", textAlign: "right" },
  unit: { width: "15%", textAlign: "right" },
  amount: { width: "16%", textAlign: "right", fontFamily: "Helvetica-Bold" },
  lineNote: { color: "#666666", fontSize: 7, marginTop: 4 },
  totals: { marginTop: 20, marginLeft: "auto", width: 210 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 },
  grand: { marginTop: 5, paddingTop: 9, borderTopWidth: 1, borderTopColor: "#171717", fontSize: 12, fontFamily: "Helvetica-Bold" },
  notice: { marginTop: 34, padding: 12, backgroundColor: "#f5f5f5", color: "#555555", lineHeight: 1.45 },
  footer: { position: "absolute", bottom: 25, left: 42, right: 42, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#e4e4e4", flexDirection: "row", justifyContent: "space-between", color: "#777777", fontSize: 7 },
});

function money(cents: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function ReceiptDocument({ order, fr }: { order: AdminOrder; fr: boolean }) {
  const date = new Date(order.createdAt).toLocaleDateString(fr ? "fr-FR" : "es-ES", { dateStyle: "long" });
  const address = Object.values(order.address).filter((value) => typeof value === "string" || typeof value === "number").join(", ");
  return <Document title={`${fr ? "Justificatif" : "Justificante"} SIGGIL ${order.reference}`} author="SIGGIL">
    <Page size="A4" style={styles.page}>
      <View style={styles.top}><View><Text style={styles.brand}>SIGGIL</Text><Text style={styles.eyebrow}>{fr ? "STREETWEAR · ESPAGNE" : "STREETWEAR · ESPAÑA"}</Text></View><View><Text style={styles.title}>{fr ? "REÇU DE COMMANDE" : "RECIBO DE PEDIDO"}</Text><Text style={styles.muted}>{fr ? "Référence" : "Referencia"} {order.reference}</Text><Text style={styles.muted}>{date}</Text></View></View>
      <View style={styles.info}><View style={styles.infoColumn}><Text style={styles.sectionTitle}>{fr ? "Client" : "Cliente"}</Text><Text style={styles.bold}>{order.buyerName}</Text>{order.buyerEmail && <Text style={styles.muted}>{order.buyerEmail}</Text>}<Text style={styles.muted}>{order.buyerPhone}</Text><Text style={styles.muted}>{address || (fr ? "Adresse non renseignée" : "Dirección no indicada")}</Text></View><View style={styles.infoColumn}><Text style={styles.sectionTitle}>{fr ? "État de la commande" : "Estado del pedido"}</Text><Text style={styles.bold}>{order.status.replaceAll("_", " ").toUpperCase()}</Text><Text style={styles.muted}>{fr ? "Devise" : "Moneda"} · EUR</Text>{order.isDemo && <Text style={styles.muted}>{fr ? "Donnée de démonstration" : "Dato de demostración"}</Text>}</View></View>
      <View style={styles.tableHead}><Text style={styles.product}>{fr ? "ARTICLE" : "ARTÍCULO"}</Text><Text style={styles.sku}>{fr ? "RÉF." : "REF."}</Text><Text style={styles.qty}>{fr ? "QTÉ" : "CANT."}</Text><Text style={styles.unit}>{fr ? "PRIX" : "PRECIO"}</Text><Text style={styles.amount}>{fr ? "TOTAL" : "TOTAL"}</Text></View>
      {order.lines.map((line) => <View key={line.id} style={styles.row}><View style={styles.product}><Text>{fr && line.nameFr ? line.nameFr : line.nameEs}</Text><Text style={styles.lineNote}>{line.color} · {fr ? "Taille" : "Talla"} {line.size}</Text></View><Text style={styles.sku}>{line.sku}</Text><Text style={styles.qty}>{line.quantity}</Text><Text style={styles.unit}>{money(line.unitPrice)}</Text><Text style={styles.amount}>{money(line.lineTotal)}</Text></View>)}
      <View style={styles.totals}><View style={styles.totalRow}><Text>{fr ? "Sous-total" : "Subtotal"}</Text><Text>{money(order.subtotal)}</Text></View>{order.discount > 0 && <View style={styles.totalRow}><Text>{fr ? "Remise" : "Descuento"}</Text><Text>-{money(order.discount)}</Text></View>}<View style={styles.totalRow}><Text>{fr ? "Livraison" : "Envío"}</Text><Text>{money(order.shipping)}</Text></View><View style={[styles.totalRow, styles.grand]}><Text>{fr ? "Total réglé / dû" : "Total pagado / pendiente"}</Text><Text>{money(order.total)}</Text></View></View>
      <Text style={styles.notice}>{fr ? "Justificatif de commande généré depuis les informations enregistrées. Ce document n'est pas une facture fiscale. Les mentions légales, l'identité fiscale du vendeur et le régime de TVA doivent être renseignés avant l'émission de factures commerciales." : "Justificante generado con los datos guardados del pedido. Este documento no es una factura fiscal. Antes de emitir facturas comerciales deben configurarse los datos legales, fiscales y el régimen de IVA del vendedor."}</Text>
      <View style={styles.footer}><Text>SIGGIL</Text><Text>{fr ? "Document de commande" : "Documento de pedido"} · {order.reference}</Text></View>
    </Page>
  </Document>;
}

export async function downloadReceiptPdf(order: AdminOrder, fr: boolean) {
  const blob = await pdf(<ReceiptDocument order={order} fr={fr} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `SIGGIL-${order.reference}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
