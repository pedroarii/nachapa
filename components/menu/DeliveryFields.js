import { formatPrice } from "lib/format.js";
import { formatCep, zoneLabel } from "lib/checkout.js";
import styles from "./checkout.module.css";

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className={styles.error}>
      {message}
    </p>
  );
}

function ZoneOption({ zone, checked, onChange }) {
  return (
    <label className={styles.zoneOption}>
      <input
        type="radio"
        name="bairro"
        className={styles.radio}
        checked={checked}
        onChange={() => onChange(zone.id)}
      />
      <span className={styles.zoneName}>
        {zone.detail ? zone.detail : zoneLabel(zone)}
      </span>
      <span className={styles.zoneFee}>{formatPrice(zone.fee_cents)}</span>
    </label>
  );
}

function ZonePicker({ choice, neighborhood, zoneId, error, onZone, onPickup }) {
  if (choice.kind === "none") {
    return (
      <div className={styles.callout}>
        <p>Ainda não entregamos nesse endereço.</p>
        <button type="button" className={styles.linkButton} onClick={onPickup}>
          Retirar no balcão
        </button>
      </div>
    );
  }

  if (choice.kind === "matched") {
    const [zone] = choice.zones;
    return (
      <p className={styles.zoneFound}>
        <span>{zoneLabel(zone)}</span>
        <span>Entrega {formatPrice(zone.fee_cents)}</span>
      </p>
    );
  }

  const isPart = choice.kind === "part";
  const legend = isPart
    ? `${choice.zones[0].name}: qual parte?`
    : neighborhood
      ? `Não achamos “${neighborhood}” na nossa lista. Qual é o seu bairro?`
      : "Qual é o seu bairro?";

  return (
    <fieldset
      className={styles.zones}
      aria-describedby={error ? "erro-bairro" : undefined}
    >
      <legend className={styles.legend}>{legend}</legend>
      {choice.zones.map((zone) => (
        <ZoneOption
          key={zone.id}
          zone={zone}
          checked={zoneId === zone.id}
          onChange={onZone}
        />
      ))}
      {!isPart && (
        <button type="button" className={styles.linkButton} onClick={onPickup}>
          Meu bairro não está na lista: vou retirar no balcão
        </button>
      )}
      <FieldError id="erro-bairro" message={error} />
    </fieldset>
  );
}

export default function DeliveryFields({
  form,
  errors,
  delivery,
  choice,
  onChange,
  onPickup,
}) {
  const field = (name) => (event) => onChange(name, event.target.value);
  const hasAddress = delivery.status === "ready";

  return (
    <div className={styles.delivery}>
      <label className={styles.field}>
        <span className={styles.label}>CEP</span>
        <input
          className={styles.input}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          value={form.cep}
          onChange={(event) => onChange("cep", formatCep(event.target.value))}
          aria-invalid={Boolean(errors.cep || delivery.error)}
          aria-describedby="erro-cep"
        />
        <FieldError id="erro-cep" message={delivery.error ?? errors.cep} />
      </label>

      {delivery.status === "loading" && (
        <p className={styles.hint} aria-live="polite">
          Buscando o endereço…
        </p>
      )}

      {hasAddress && (
        <>
          <p className={styles.place}>
            {[delivery.quote.address.neighborhood, delivery.quote.address.city]
              .filter(Boolean)
              .join(" · ")}
          </p>

          <label className={styles.field}>
            <span className={styles.label}>Rua</span>
            <input
              className={styles.input}
              autoComplete="address-line1"
              maxLength={120}
              value={form.street}
              onChange={field("street")}
              aria-invalid={Boolean(errors.street)}
              aria-describedby="erro-rua"
            />
            <FieldError id="erro-rua" message={errors.street} />
          </label>

          <div className={styles.row}>
            <label className={`${styles.field} ${styles.narrow}`}>
              <span className={styles.label}>Número</span>
              <input
                className={styles.input}
                inputMode="numeric"
                maxLength={20}
                value={form.number}
                onChange={field("number")}
                aria-invalid={Boolean(errors.number)}
                aria-describedby="erro-numero"
              />
              <FieldError id="erro-numero" message={errors.number} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>
                Complemento <span className={styles.optional}>(opcional)</span>
              </span>
              <input
                className={styles.input}
                autoComplete="address-line2"
                maxLength={80}
                placeholder="Quadra, lote, casa, apto"
                value={form.complement}
                onChange={field("complement")}
              />
            </label>
          </div>

          <ZonePicker
            choice={choice}
            neighborhood={delivery.quote.address.neighborhood}
            zoneId={form.zoneId}
            error={errors.zoneId}
            onZone={(zoneId) => onChange("zoneId", zoneId)}
            onPickup={onPickup}
          />
        </>
      )}
    </div>
  );
}
