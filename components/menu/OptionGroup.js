import { formatPrice } from "lib/format.js";
import { groupHint, groupQuantity } from "lib/item.js";
import Stepper from "./Stepper.js";
import styles from "./sheet.module.css";

function inputType(group) {
  if (group.max_select === 1 && group.min_select > 0) return "radio";
  if (group.max_select === 1 || !group.allow_repeat) return "checkbox";
  return "stepper";
}

function OptionLabel({ option }) {
  return (
    <span className={styles.optionText}>
      <span>{option.name}</span>
      {option.price_cents > 0 && (
        <span className={styles.optionPrice}>
          + {formatPrice(option.price_cents)}
        </span>
      )}
    </span>
  );
}

export default function OptionGroup({ group, selection, onSelect, onRemove }) {
  const type = inputType(group);
  const chosen = selection[group.id] ?? {};
  const total = groupQuantity(selection, group);
  const isFull = total >= group.max_select;
  const isMissing = total < group.min_select;

  return (
    <fieldset className={styles.group}>
      <legend className={styles.groupHead}>
        <span className={styles.groupName}>{group.name}</span>
        <span
          className={`${styles.groupHint} ${isMissing ? styles.groupHintRequired : ""}`}
        >
          {groupHint(group)}
        </span>
      </legend>
      <ul className={styles.options}>
        {group.options.map((option) => {
          const amount = chosen[option.id] ?? 0;

          if (type === "stepper") {
            return (
              <li key={option.id} className={styles.option}>
                <OptionLabel option={option} />
                <Stepper
                  label={option.name}
                  value={amount}
                  canDecrease={amount > 0}
                  canIncrease={!isFull}
                  onDecrease={() => onRemove(group, option.id)}
                  onIncrease={() => onSelect(group, option.id)}
                />
              </li>
            );
          }

          return (
            <li key={option.id}>
              <label className={styles.option}>
                <OptionLabel option={option} />
                <input
                  type={type}
                  className={styles.check}
                  name={group.id}
                  checked={amount > 0}
                  disabled={type === "checkbox" && isFull && amount === 0}
                  onChange={() => onSelect(group, option.id)}
                />
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
