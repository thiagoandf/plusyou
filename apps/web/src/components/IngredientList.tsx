import { groupBySection, type Language, type LocalizedIngredient, type MeasureSystem } from "@plusyou/core";
import { useMessages } from "../i18n/index.ts";
import { Amount } from "./Amount.tsx";

export function IngredientList({ ingredients, factor, system, language }: {
  ingredients: LocalizedIngredient[];
  factor: number;
  system: MeasureSystem;
  language: Language;
}) {
  const m = useMessages();
  return groupBySection(ingredients).map((group, groupIndex) => (
    <section key={groupIndex}>
      {group.section && <h3 className="section-title">{group.section}</h3>}
      <ul className="ingredients">
        {group.items.map((ingredient, index) => (
          <li key={index}>
            <input type="checkbox" aria-label={m.recipe.isReady(ingredient.name)} />
            <div className="ingredient-amount">
              <Amount ingredient={ingredient} factor={factor} system={system} language={language} />
            </div>
            <span className="ingredient-name">
              {ingredient.name}
              {ingredient.note && <span className="muted">, {ingredient.note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}
