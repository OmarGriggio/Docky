import {Client, ClientWithAddresses, NewClientAddress, UpdateClientData} from "./client.types"
import { createClientInDB, updateClientInDB, archiveClientInDB, unarchiveClientInDB, getClientByIdFromDB, getClientByEmail, getClientsFromDB, lockClientNumberingInDB, getHighestClientSequenceFromDB, tryLockClientImportInDB, createClientsInDB } from "./client.repository";
import { formatNumber, nextSequence, numberPattern, resetsEveryYear } from "../../shared/numbering/number-format";
import { getNumberingSettingsServ, nextNumberServ } from "../numbering/numbering.service";
import { createAddressInDB, createPrimaryAddressesInDB, getAddressesByClientIdFromDB } from "./address.repository";
import { NotFoundError, ConflictError, AppError } from "../../shared/types/errors";
import { withTransaction } from "../../shared/config/database";
import { checkImportRows, ClientImportRow, ImportContext, ImportRowResult, MAX_IMPORT_ROWS, nameKey } from "./client-import";

export const getAllClientsServ = async (company_id: number, includeArchived = false) => {
  return await getClientsFromDB(company_id, includeArchived);
};

export const getClientByIdServ = async (id: number, company_id: number): Promise<ClientWithAddresses> => {
  const client = await getClientByIdFromDB(id, company_id);
  if (!client) {
    throw new NotFoundError("Client not found");
  }

  const addresses = await getAddressesByClientIdFromDB(id);
  return { ...client, addresses };
};

const ADDRESS_MAX_LENGTHS = { attention: 100, street: 100, postal_code: 20, city: 100, country: 100 } as const;

// Same fields the client detail page's own address form requires - only the
// attention line is optional.
const resolveNewClientAddress = (address: NewClientAddress): NewClientAddress => {
  const resolved = {} as Record<keyof NewClientAddress, string | null>;
  for (const [field, max] of Object.entries(ADDRESS_MAX_LENGTHS) as [keyof NewClientAddress, number][]) {
    const value = typeof address[field] === "string" ? address[field].trim() : "";
    if (!value && field !== "attention") {
      throw new AppError(`address.${field} is required`, 400);
    }
    if (value.length > max) {
      throw new AppError(`address.${field} must be ${max} characters or fewer`, 400);
    }
    resolved[field] = value || null;
  }
  return resolved as NewClientAddress;
};

// The client's number is generated, in the company's format (Paramètres >
// Numérotation - C0001, C0002... by default), whatever the request says. An
// address given with the client becomes its primary one, created in the same
// transaction - never a client left half-created without it.
export const addClientServ = async (clientData: Omit<Client, "id" | "company_id" | "language" | "client_number">, company_id: number, address?: NewClientAddress | null) => {
  // Email is optional - an empty one is stored as NULL, not ''.
  clientData = { ...clientData, email: clientData.email || null };
  if (clientData.email && await getClientByEmail(clientData.email, company_id)) {
    throw new ConflictError("Client email already exists");
  }
  const newAddress = address ? resolveNewClientAddress(address) : null;

  return await withTransaction(async () => {
    await lockClientNumberingInDB(company_id);
    const client_number = await nextNumberServ(company_id, "CLIENT");
    const client = await createClientInDB({ ...clientData, client_number, company_id });
    if (newAddress) {
      await createAddressInDB({ ...newAddress, client_id: client.id, is_primary: true, company_id });
    }
    return client;
  });
}

// The "Non défini" placeholder (see client.types.ts) is fixed: its greeting
// and language are what every typed-in recipient's PDF uses, and archiving
// it would hide every document made out that way.
const assertNotPlaceholder = (client: Client) => {
  if (client.is_placeholder) {
    throw new ConflictError("The \"Non défini\" client can't be changed");
  }
};

export const updateClientServ = async (id: number, company_id: number, data: UpdateClientData) => {
  const client = await getClientByIdFromDB(id, company_id);
  if (!client) {
    throw new NotFoundError("Client not found");
  }
  assertNotPlaceholder(client);
  data = { ...data, email: data.email || null };

  // Same uniqueness rule as addClientServ - only re-checked if the email
  // actually changed, and excluding this client's own current row.
  if (data.email && data.email !== client.email) {
    const existing = await getClientByEmail(data.email, company_id);
    if (existing) {
      throw new ConflictError("Client email already exists");
    }
  }

  return await updateClientInDB(id, company_id, data);
}

export const archiveClientServ = async (id: number, company_id: number) => {
  const client = await getClientByIdFromDB(id, company_id);
  if (!client) {
    throw new NotFoundError("Client not found");
  }
  assertNotPlaceholder(client);
  return await archiveClientInDB(id, company_id);
}

export const unarchiveClientServ = async (id: number, company_id: number) => {
  const client = await getClientByIdFromDB(id, company_id);
  if (!client) {
    throw new NotFoundError("Client not found");
  }
  assertNotPlaceholder(client);
  return await unarchiveClientInDB(id, company_id);
}

export interface ClientImportRequest {
  rows: ClientImportRow[];
  // An address's country when the file has none, in the user's language.
  defaultCountry?: string;
  language?: "FR" | "EN" | "DE";
}

export interface ClientImportReport {
  rows: ImportRowResult[];
  // How many clients were created - 0 for a dry run, or when any row has an error.
  created: number;
}

// What the company already has that a row may collide with - archived
// clients included, their numbers are never handed out again.
const importContext = async (company_id: number, request: ClientImportRequest): Promise<ImportContext> => {
  const clients = await getClientsFromDB(company_id, true);
  const numbering = await getNumberingSettingsServ(company_id, "CLIENT");
  const country = typeof request.defaultCountry === "string" && request.defaultCountry.trim()
    ? request.defaultCountry.trim().slice(0, 100)
    : "Suisse";
  return {
    existingNumbers: new Set(clients.map(client => client.client_number)),
    existingEmails: new Set(clients.filter(client => client.email).map(client => client.email!.toLowerCase())),
    existingNameKeys: new Set(
      clients
        .filter(client => !client.is_placeholder)
        .map(client => nameKey(client.company_name || `${client.first_name ?? ""} ${client.last_name ?? ""}`, client.address_postal_code))
    ),
    defaultCountry: country,
    language: request.language === "EN" || request.language === "DE" ? request.language : "FR",
    numberFormat: numbering.number_format,
    year: new Date().getFullYear(),
  };
};

// POST /client/import (see client-import.ts): a dry run only judges the rows
// - the preview. A real import judges them again, under the client numbering
// lock so nothing created meanwhile can collide, and creates them all or none:
// a single row with an error and nothing is written. Rows with a number keep
// it; the others get the next ones after the highest number there is then,
// the imported ones included. One real import at a time per company (a 409
// for a second one), written in two statements - its connection and lock are
// held for milliseconds, not 2000 round trips.
export const importClientsServ = async (company_id: number, request: ClientImportRequest, dryRun: boolean): Promise<ClientImportReport> => {
  if (!Array.isArray(request?.rows)) {
    throw new AppError("rows must be a list", 400);
  }
  if (request.rows.length > MAX_IMPORT_ROWS) {
    throw new AppError(`At most ${MAX_IMPORT_ROWS} rows can be imported at once`, 400, "TOO_MANY_ROWS");
  }
  const rows = request.rows.map(row => (row && typeof row === "object" ? row : {}));

  if (dryRun) {
    return { rows: checkImportRows(rows, await importContext(company_id, request)), created: 0 };
  }

  return await withTransaction(async () => {
    if (!(await tryLockClientImportInDB(company_id))) {
      throw new ConflictError("Another import is already running for this company");
    }
    await lockClientNumberingInDB(company_id);
    const context = await importContext(company_id, request);
    const results = checkImportRows(rows, context);
    if (results.some(result => result.errors.length > 0)) {
      return { rows: results, created: 0 };
    }

    // The rows without a number get the next ones in the company's format,
    // after the highest there is - the imported ones included - and never
    // one the company or the file already has.
    const { numberFormat: format, year } = context;
    const pattern = numberPattern(format, year);
    const importedSequences = results
      .map(result => Number(result.client.client_number?.match(new RegExp(pattern))?.[1] ?? 0));
    const highest = Math.max(await getHighestClientSequenceFromDB(company_id, pattern) ?? 0, ...importedSequences);
    const numbering = await getNumberingSettingsServ(company_id, "CLIENT");
    let sequence = nextSequence(highest || null, { start: numbering.start_number, startYear: numbering.start_year, year, yearly: resetsEveryYear(format) });
    const taken = new Set([...context.existingNumbers, ...results.map(result => result.client.client_number).filter(number => number !== null)]);
    const nextFree = (): string => {
      let number = formatNumber(format, year, sequence++);
      while (taken.has(number)) {
        number = formatNumber(format, year, sequence++);
      }
      return number;
    };

    const numbered = results.map(({ client, address }) => ({
      client: { ...client, client_number: client.client_number ?? nextFree() },
      address,
    }));
    const ids = await createClientsInDB(company_id, numbered.map(({ client }) => client));
    await createPrimaryAddressesInDB(company_id, numbered
      .filter(({ address }) => address !== null)
      .map(({ client, address }) => ({ ...address!, client_id: ids.get(client.client_number)! })));
    return { rows: results, created: results.length };
  });
};
