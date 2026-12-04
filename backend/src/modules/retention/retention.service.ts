import { withTransaction } from "../../shared/config/database";
import { recordServerErrorServ } from "../error-log/error_log.service";
import { deleteCompanyServ } from "../companies/company.service";
import { sendEmail } from "../../shared/email/email";
import { buildTrialDeletionEmail } from "./trial-deletion.email";
import {
  deleteErrorGroupsLastSeenBeforeInDB,
  deleteLoginHistoryBeforeInDB,
  deleteTokensExpiredBeforeInDB,
  getCompanyAdminsFromDB,
  getWarnedTrialForDeletionFromDB,
  isUnconfirmedSignupForDeletionInDB,
  getTrialsToWarnFromDB,
  getUnconfirmedSignupsFromDB,
  getWarnedTrialsFromDB,
  markDeletionWarnedInDB,
} from "./retention.repository";
import {
  daysBefore,
  deletionDateFor,
  ERROR_GROUP_MONTHS,
  LOGIN_HISTORY_MONTHS,
  monthsBefore,
  SPENT_TOKEN_DAYS,
  swissDate,
  UNCONFIRMED_SIGNUP_DAYS,
  warnTrialsEndedBefore,
} from "./retention";

// Every step on its own: one failing (recorded - Paramètres > Erreurs,
// Discord) never stops the others.
const step = async <T>(name: string, work: () => Promise<T>): Promise<T | null> => {
  try {
    return await work();
  } catch (err) {
    await recordServerErrorServ(err, { location: `retention: ${name}`, company_id: null, user_id: null });
    return null;
  }
};

// Warns each trial over for 76 days that it'll be deleted - every active
// admin, in their language. Marked warned only once every e-mail went out:
// a failure (SMTP down) is tried again the next day; a trial with no active
// admin is never marked - nobody was warned, so it's never deleted (logged
// for the platform admin to look at).
const warnAbandonedTrials = async (now: Date): Promise<number> => {
  let warned = 0;
  for (const trial of await getTrialsToWarnFromDB(warnTrialsEndedBefore(now))) {
    const sent = await step(`warning company ${trial.id}`, async () => {
      const deletion = swissDate(deletionDateFor(new Date(trial.trial_ends_at), now));
      const admins = await getCompanyAdminsFromDB(trial.id);
      if (admins.length === 0) {
        console.log(`retention: company ${trial.id} not warned - no active admin to warn`);
        return false;
      }
      for (const admin of admins) {
        await sendEmail(buildTrialDeletionEmail(admin.email, admin.language, trial.name ?? "", swissDate(new Date(trial.trial_ends_at)), deletion));
      }
      await markDeletionWarnedInDB(trial.id, now);
      return true;
    });
    if (sent) {
      warned++;
    }
  }
  return warned;
};

// Deletes each warned trial whose deletion date has come - with all its
// data, like the platform admin's 🗑 (deleteCompanyServ).
const deleteAbandonedTrials = async (now: Date): Promise<number> => {
  let deleted = 0;
  for (const trial of await getWarnedTrialsFromDB()) {
    if (deletionDateFor(new Date(trial.trial_ends_at), new Date(trial.deletion_warned_at!)).getTime() > now.getTime()) {
      continue;
    }
    // Checked again with its row locked, in the deletion's own transaction.
    const deletedNow = await step(`deleting company ${trial.id}`, () => withTransaction(async () => {
      const current = await getWarnedTrialForDeletionFromDB(trial.id);
      if (!current || deletionDateFor(new Date(current.trial_ends_at), new Date(current.deletion_warned_at!)).getTime() > now.getTime()) {
        return false;
      }
      await deleteCompanyServ(trial.id);
      return true;
    }));
    if (deletedNow) {
      console.log(`retention: company ${trial.id} deleted (trial ended ${swissDate(new Date(trial.trial_ends_at))}, never subscribed)`);
      deleted++;
    }
  }
  return deleted;
};

// Deletes each signup never confirmed within UNCONFIRMED_SIGNUP_DAYS - the
// company and its account, like the 🗑, freeing the address.
const deleteUnconfirmedSignups = async (now: Date): Promise<number> => {
  let deleted = 0;
  const createdBefore = daysBefore(now, UNCONFIRMED_SIGNUP_DAYS);
  for (const id of await getUnconfirmedSignupsFromDB(createdBefore)) {
    const deletedNow = await step(`deleting unconfirmed company ${id}`, () => withTransaction(async () => {
      if (!(await isUnconfirmedSignupForDeletionInDB(id, createdBefore))) {
        return false;
      }
      await deleteCompanyServ(id);
      return true;
    }));
    if (deletedNow) {
      console.log(`retention: company ${id} deleted (e-mail never confirmed)`);
      deleted++;
    }
  }
  return deleted;
};

export interface RetentionResult {
  loginHistory: number | null;
  errorGroups: number | null;
  tokens: number | null;
  trialsWarned: number | null;
  trialsDeleted: number | null;
  unconfirmedDeleted: number | null;
}

export const runRetentionServ = async (now = new Date()): Promise<RetentionResult> => {
  const result: RetentionResult = {
    loginHistory: await step("login history", () => deleteLoginHistoryBeforeInDB(monthsBefore(now, LOGIN_HISTORY_MONTHS))),
    errorGroups: await step("error groups", () => deleteErrorGroupsLastSeenBeforeInDB(monthsBefore(now, ERROR_GROUP_MONTHS))),
    tokens: await step("expired tokens", () => deleteTokensExpiredBeforeInDB(daysBefore(now, SPENT_TOKEN_DAYS))),
    unconfirmedDeleted: await step("unconfirmed signups", () => deleteUnconfirmedSignups(now)),
    // Deletions first: a trial warned today is never deleted in the same run.
    trialsDeleted: await step("abandoned trials' deletion", () => deleteAbandonedTrials(now)),
    trialsWarned: await step("abandoned trials' warning", () => warnAbandonedTrials(now)),
  };
  console.log("retention:", JSON.stringify(result));
  return result;
};

const DAY = 24 * 60 * 60 * 1000;

// Once a minute after the server starts (not in its way while it starts),
// then every day - from server.ts, never from app.ts (the integration tests
// load the app and call runRetentionServ themselves). A redeploy runs it
// again; every step is safe to repeat.
export const scheduleRetention = (): void => {
  const run = () => void runRetentionServ().catch(err => console.error("retention:", err));
  setTimeout(() => {
    run();
    setInterval(run, DAY).unref();
  }, 60_000).unref();
};
