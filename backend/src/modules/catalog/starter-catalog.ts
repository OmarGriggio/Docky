import { Language } from "../users/user.types";
import { ResourceType } from "./resource.types";

// What a company signing up on its own finds in its catalog - a handful of
// lines any trade bills, at indicative prices, so a first quote can be
// written right away. Nothing to clean up: each is useful as is or once its
// price is adjusted. In the language the signup form was filled in. Only
// their own units go in the unit list - the user adds the rest as needed.
export interface StarterResource {
  type: ResourceType;
  name: string;
  unit: string;
  selling_price: number;
  purchase_price: number | null;
}

const UNITS: Record<Language, { hour: string; flatRate: string }> = {
  FR: { hour: "Heure", flatRate: "Forfait" },
  EN: { hour: "Hour", flatRate: "Flat rate" },
  DE: { hour: "Stunde", flatRate: "Pauschale" },
};

const NAMES: Record<Language, [string, string, string, string, string]> = {
  FR: ["Main-d'œuvre qualifiée", "Apprenti", "Déplacement", "Évacuation des déchets", "Petit matériel et fournitures"],
  EN: ["Skilled labour", "Apprentice", "Travel", "Waste disposal", "Small materials and supplies"],
  DE: ["Fachkraft", "Lernende/r", "Anfahrt", "Entsorgung", "Kleinmaterial und Verbrauchsmaterial"],
};

export const starterCatalog = (language: Language): { units: string[]; resources: StarterResource[] } => {
  const unit = UNITS[language] ?? UNITS.FR;
  const [skilled, apprentice, travel, waste, smallMaterials] = NAMES[language] ?? NAMES.FR;
  return {
    units: [unit.hour, unit.flatRate],
    resources: [
      { type: "SERVICE", name: skilled, unit: unit.hour, selling_price: 95, purchase_price: null },
      { type: "SERVICE", name: apprentice, unit: unit.hour, selling_price: 45, purchase_price: null },
      { type: "SERVICE", name: travel, unit: unit.flatRate, selling_price: 60, purchase_price: null },
      { type: "SERVICE", name: waste, unit: unit.flatRate, selling_price: 150, purchase_price: null },
      { type: "MATERIAL", name: smallMaterials, unit: unit.flatRate, selling_price: 50, purchase_price: 30 },
    ],
  };
};
