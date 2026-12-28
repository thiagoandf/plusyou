import { groupBySection, type Ingredient, type MeasureSystem } from "@plusyou/core";
import { Amount } from "./Amount.tsx";

export function IngredientList({ ingredients, factor, system }: {
  ingredients: Ingredient[];
  factor: number;
  system: MeasureSystem;
}) {
  return groupBySection(ingredients).map((group, groupIndex) => (
    <section key={groupIndex}>
      {group.section && <h3 className="section-title">{group.section}</h3>}
      <ul className="ingredients">
        {group.items.map((ingredient, index) => (
          <li key={index}>
            <input type="checkbox" aria-label={`${ingredient.name} is ready`} />
            <span className="ingredient-amount">
              <Amount ingredient={ingredient} factor={factor} system={system} />
            </span>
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
