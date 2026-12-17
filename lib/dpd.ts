import { db } from "./server";
import { today } from "./ledger";
import { z } from "zod";
async function sync() {
  const r = await fetch(
    "https://health-products.canada.ca/api/drug/drugproduct/?lang=en&type=json",
    { signal: AbortSignal.timeout(120000) },
  );
  if (!r.ok) throw Error("Drug product request failed");
  const data = z
    .array(
      z.object({
        drug_identification_number: z.string(),
        company_name: z.string().nullable(),
        brand_name: z.string().nullable(),
      }),
    )
    .parse(await r.json());
  const rows = new Map(
    data
      .filter(
        (x) =>
          /^\d{8}$/.test(x.drug_identification_number) &&
          x.company_name &&
          x.brand_name,
      )
      .map((x) => [
        x.drug_identification_number,
        {
          din: x.drug_identification_number,
          brand: x.brand_name,
          company: x.company_name,
          updated: today(),
        },
      ]),
  );
  if (!rows.size) throw Error("Empty DPD feed");
  const client = db(),
    values = Array.from(rows.values());
  for (let i = 0; i < values.length; i += 500) {
    const { error } = await client
      .from("drug_master")
      .upsert(values.slice(i, i + 500));
    if (error) throw error;
  }
  console.log("Updated " + rows.size + " DIN references");
}
void sync();
