import { useEffect, useRef, useState } from "react";
import { formatPrice } from "lib/format.js";
import {
  MAX_QUANTITY,
  NOTE_MAX_LENGTH,
  itemTotalCents,
  removeOption,
  selectOption,
  validateItem,
} from "lib/item.js";
import OptionGroup from "./OptionGroup.js";
import Stepper from "./Stepper.js";
import styles from "./sheet.module.css";

export default function ProductSheet({ product, onClose }) {
  const dialogRef = useRef(null);
  const [selection, setSelection] = useState({});
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  const item = { selection, quantity, note };
  const errors = validateItem(product, item);
  const total = itemTotalCents(product, item);

  function handleBackdropClick(event) {
    if (event.target === dialogRef.current) dialogRef.current.close();
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      aria-labelledby="produto-titulo"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <div className={styles.panel}>
        <div className={styles.bar}>
          <button
            type="button"
            className={styles.close}
            onClick={() => dialogRef.current.close()}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>

        <div className={styles.scroll}>
          <header className={styles.head}>
            {product.image_url && (
              <img
                className={styles.photo}
                src={product.image_url}
                alt=""
                width={200}
                height={200}
              />
            )}
            <div>
              <h2 id="produto-titulo" className={styles.name}>
                {product.name}
              </h2>
              {product.description && (
                <p className={styles.description}>{product.description}</p>
              )}
              <p className={styles.basePrice}>
                {formatPrice(product.price_cents)}
              </p>
            </div>
          </header>

          {product.option_groups.map((group) => (
            <OptionGroup
              key={group.id}
              group={group}
              selection={selection}
              onSelect={(target, optionId) =>
                setSelection((current) =>
                  selectOption(current, target, optionId),
                )
              }
              onRemove={(target, optionId) =>
                setSelection((current) =>
                  removeOption(current, target, optionId),
                )
              }
            />
          ))}

          <div className={styles.noteField}>
            <label htmlFor="observacao" className={styles.groupName}>
              Alguma observação?
            </label>
            <textarea
              id="observacao"
              className={styles.note}
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              placeholder="Ex.: sem cebola, pão bem tostado, carne bem passada"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <p className={styles.counter}>
              {note.length}/{NOTE_MAX_LENGTH}
            </p>
          </div>
        </div>

        <footer className={styles.footer}>
          <p className={styles.status} aria-live="polite">
            {errors[0] ?? "Pedido pelo site chegando em breve."}
          </p>
          <Stepper
            label="unidade"
            value={quantity}
            canDecrease={quantity > 1}
            canIncrease={quantity < MAX_QUANTITY}
            onDecrease={() => setQuantity((current) => current - 1)}
            onIncrease={() => setQuantity((current) => current + 1)}
          />
          <button type="button" className={styles.add} disabled>
            <span>Em breve</span>
            <span>{formatPrice(total)}</span>
          </button>
        </footer>
      </div>
    </dialog>
  );
}
