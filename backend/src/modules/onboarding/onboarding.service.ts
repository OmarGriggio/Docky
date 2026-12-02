import { Language } from "../users/user.types";
import { createStarterCatalogServ } from "../catalog/resource.service";
import { Resource } from "../catalog/resource.types";
import { addClientServ, updateClientServ } from "../clients/client.service";
import { Client } from "../clients/client.types";
import { acceptQuoteServ, addDocumentServ, replaceDocumentContentServ, updateDocumentStatusServ } from "../documents/document.service";
import { CreateDocumentData } from "../documents/document.types";
import { getSectionsForDocumentServ, updateSectionServ } from "../documents/document_section.service";
import { getProjectByIdServ } from "../projects/project.service";
import { swissToday } from "../documents/paid-date";
import { StarterDocument, starterSamples } from "./starter-samples";
import { deleteSampleDataInDB, markSampleClientsInDB } from "./onboarding.repository";
import { withTransaction } from "../../shared/config/database";
import { deleteFilesWithPrefixServ } from "../../shared/storage/storage.service";
import { recordServerErrorServ } from "../error-log/error_log.service";

// What a company signing up on its own starts with (user.service.ts's
// createUserService, inside the registration's transaction): its starter
// catalog, then a few sample clients and documents dated from today
// (starter-samples.ts). Through the same services as the app's own screens -
// numbered, totalled, frozen and planned exactly like the real thing.
export const createStarterDataServ = async (company_id: number, language: Language): Promise<void> => {
  const resources = await createStarterCatalogServ(company_id, language);
  const samples = starterSamples(language, swissToday());

  const clients: Client[] = [];
  for (const sample of samples.clients) {
    const { address, ...fields } = sample;
    const data = { ...fields, title: null, email: null, note: null, is_active: true, is_placeholder: false };
    const client = await addClientServ(data, company_id, { ...address, attention: null });
    // Their documents print in the signup's language, like the rest.
    clients.push(language === "FR" ? client : await updateClientServ(client.id, company_id, { ...data, language }));
  }
  // Marked: "Supprimer les exemples" removes them and all that's theirs.
  await markSampleClientsInDB(company_id, clients.map(client => client.id));

  const createDocument = async (type: "QUOTE" | "INVOICE", sample: StarterDocument) => {
    const document = await addDocumentServ({
      type,
      client_id: clients[sample.client].id,
      address_id: null,
      parent_document_id: null,
      reference_client: sample.reference_client,
      date: sample.date,
      due_date: sample.due_date,
      discount: 0,
      vat_rate: 8.1,
      introduction: null,
      conclusion: null,
      payment_terms: null,
      service_date_start: null,
      service_date_end: null,
      template_id: null,
    } as unknown as CreateDocumentData, company_id);
    await replaceDocumentContentServ(document.id, company_id, sample.sections.map(section => ({
      title: section.title,
      description: null,
      lines: section.lines.map(line => lineOf(resources[line.resource], line.quantity)),
    })));
    return document;
  };

  // The chantier: its quote accepted, its two sections planned - one a day.
  const chantierQuote = await createDocument("QUOTE", samples.chantierQuote);
  await updateDocumentStatusServ(chantierQuote.id, company_id, "SENT");
  const { project_id } = await acceptQuoteServ(chantierQuote.id, company_id);
  const project = await getProjectByIdServ(project_id, company_id);
  const sections = await getSectionsForDocumentServ(project.document_id, company_id);
  for (const [index, day] of samples.chantierDays.entries()) {
    if (sections[index]) {
      await updateSectionServ(sections[index].id, company_id, { date_start: day.start, date_end: day.end } as never);
    }
  }

  const openQuote = await createDocument("QUOTE", samples.openQuote);
  await updateDocumentStatusServ(openQuote.id, company_id, "SENT");

  // The older one first, so the numbers follow the dates.
  const paidInvoice = await createDocument("INVOICE", samples.paidInvoice);
  await updateDocumentStatusServ(paidInvoice.id, company_id, "PAID", samples.paidInvoice.paid_date);

  const sentInvoice = await createDocument("INVOICE", samples.sentInvoice);
  await updateDocumentStatusServ(sentInvoice.id, company_id, "SENT");
};

// "Supprimer les exemples" (the dashboard's banner, the company's admin):
// the sample clients and every document, chantier and address tied to them,
// for good - none was ever the company's own. Its numbering, which follows
// the highest number in use, then starts again from its first one. The
// starter catalog stays (real lines, real prices to adjust). The chantiers'
// files, once committed - a failure there is recorded, never a half-done
// deletion.
export const deleteSampleDataServ = async (company_id: number): Promise<void> => {
  const projectIds = await withTransaction(() => deleteSampleDataInDB(company_id));
  for (const projectId of projectIds) {
    deleteFilesWithPrefixServ(`companies/${company_id}/projects/${projectId}/`)
      .catch(err => void recordServerErrorServ(err, { location: "sample data deletion: a chantier's files", company_id, user_id: null }));
  }
};

const lineOf = (resource: Resource, quantity: number) => ({
  type: resource.type,
  label: resource.name,
  quantity,
  unit: resource.unit,
  unit_price: Number(resource.selling_price),
  resource_id: resource.id,
});
