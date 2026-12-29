import { groupBySection, type Language, type LocalizedIngredient, type MeasureSystem } from "@plusyou/core";
import { useMessages } from "../i18n/index.ts";
import { Amount } from "./Amount.tsx";

export function IngredientList({ ingredients, factor, system, language, ticked, onTick }: {
  ingredients: LocalizedIngredient[];
  factor: number;
  system: MeasureSystem;
  language: Language;
  /** Positions of the ingredients ticked off. */
  ticked: number[];
  onTick: (ticked: number[]) => void;
}) {
  const m = useMessages();
  const positioned = ingredients.map((ingredient, position) => ({ ingredient, position, section: ingredient.section }));
  const toggle = (position: number) =>
    onTick(ticked.includes(position) ? ticked.filter((other) => other !== position) : [...ticked, position]);
  return (
    <div className="ingredient-sections">
      {groupBySection(positioned).map((group, groupIndex) => (
        <section key={groupIndex}>
          {group.section && <h3 className="section-title">{group.section}</h3>}
          <ul className="ingredients">
            {group.items.map(({ ingredient, position }) => (
              <li key={position}>
                <input
                  type="checkbox"
                  aria-label={m.recipe.isReady(ingredient.name)}
                  checked={ticked.includes(position)}
                  onChange={() => toggle(position)}
                />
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
      ))}
      {ticked.length > 0 && (
        <button type="button" className="link-button untick" onClick={() => onTick([])}>{m.recipe.untickAll}</button>
      )}
    </div>
  );
}
