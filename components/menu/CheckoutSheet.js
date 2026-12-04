import { useState } from "react";
import { useDeliveryQuote } from "hooks/useDeliveryQuote.js";
import { useOrderStatus } from "hooks/useOrderStatus.js";
import {
  checkoutTotals,
  formatPhone,
  orderPayload,
  validateCheckout,
  zoneChoice,
} from "lib/checkout.js";
import { formatCpf } from "lib/cpf.js";
import { formatPrice } from "lib/format.js";
import DeliveryFields from "./DeliveryFields.js";
import PixPayment, { PaymentConfirmed } from "./PixPayment.js";
import Sheet from "./Sheet.js";
import sheetStyles from "./sheet.module.css";
import styles from "./checkout.module.css";

const EMPTY_FORM = {
  name: "",
  phone: "",
  cpf: "",
  fulfillment: null,
  cep: "",
  street: "",
  number: "",
  complement: "",
  zoneId: null,
};

function TextField({ label, hint, error, id, ...input }) {
  const describedBy = [hint && `${id}-dica`, error && `${id}-erro`]
    .filter(Boolean)
    .join(" ");
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        id={id}
        className={styles.input}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint && (
        <span id={`${id}-dica`} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-erro`} className={styles.error}>
          {error}
        </span>
      )}
    </label>
  );
}

function Summary({ totals, fulfillment }) {
  const fee =
    fulfillment === "delivery" ? formatPrice(totals.feeCents) : "Grátis";
  return (
    <dl className={styles.summary}>
      <div>
        <dt>Itens</dt>
        <dd>{formatPrice(totals.subtotalCents)}</dd>
      </div>
      <div>
        <dt>{fulfillment === "pickup" ? "Retirada" : "Entrega"}</dt>
        <dd>{fulfillment ? fee : "–"}</dd>
      </div>
      <div className={styles.summaryTotal}>
        <dt>Total</dt>
        <dd>{formatPrice(totals.totalCents)}</dd>
      </div>
    </dl>
  );
}

function Confirmation({ storeSlug, order, onClose }) {
  const status = useOrderStatus(storeSlug, order.id, order.status);

  return (
    <div className={styles.done}>
      <p className={styles.doneBadge} aria-hidden="true">
        ✓
      </p>
      <h2 id="checkout-titulo" className={sheetStyles.name}>
        Pedido nº {order.number} recebido
      </h2>
      <p className={styles.doneText}>
        Total de {formatPrice(order.total_cents)}
        {order.delivery_zone_name
          ? `, com entrega no ${order.delivery_zone_name}.`
          : ", para retirar no balcão."}
      </p>
      {status === "pending_payment" ? (
        <PixPayment storeSlug={storeSlug} orderId={order.id} />
      ) : (
        <PaymentConfirmed number={order.number} />
      )}
      <button type="button" className={sheetStyles.add} onClick={onClose}>
        <span>Voltar ao cardápio</span>
      </button>
    </div>
  );
}

async function sendOrder(storeSlug, payload) {
  const response = await fetch(`/api/v1/stores/${storeSlug}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      body.error ?? "Não foi possível registrar o pedido. Tente de novo.",
    );
  }
  return body;
}

export default function CheckoutSheet({ storeSlug, cart, onBack, onClose }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [showErrors, setShowErrors] = useState(false);
  const [submit, setSubmit] = useState({ status: "idle", error: null });
  const [order, setOrder] = useState(null);
  const [quotedCep, setQuotedCep] = useState(null);

  const delivery = useDeliveryQuote(
    storeSlug,
    form.fulfillment === "delivery" ? form.cep : "",
  );
  const quote = delivery.status === "ready" ? delivery.quote : null;
  const choice = zoneChoice(quote);

  // Quando chega a resposta de um CEP novo, preenche a rua e o bairro uma vez;
  // depois o cliente pode corrigir a rua à vontade.
  if (quote && quote.address.cep !== quotedCep) {
    setQuotedCep(quote.address.cep);
    setForm((current) => ({
      ...current,
      street: quote.address.street || current.street,
      zoneId: choice.zoneId,
    }));
  }

  const context = { lines: cart.lines, quote };
  const errors = validateCheckout(form, context);
  const visibleErrors = showErrors ? errors : {};
  const zone = choice.zones.find(({ id }) => id === form.zoneId) ?? null;
  const totals = checkoutTotals(cart.lines, form.fulfillment, zone);
  const isSending = submit.status === "sending";

  function change(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSending) return;
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }

    setSubmit({ status: "sending", error: null });
    try {
      const created = await sendOrder(storeSlug, orderPayload(form, context));
      cart.clear();
      setOrder(created);
    } catch (error) {
      setSubmit({ status: "error", error: error.message });
    }
  }

  if (order) {
    return (
      <Sheet labelledBy="checkout-titulo" onClose={onClose}>
        <Confirmation storeSlug={storeSlug} order={order} onClose={onClose} />
      </Sheet>
    );
  }

  const footer = (
    <>
      {submit.error && (
        <p className={styles.submitError} role="alert">
          {submit.error}
        </p>
      )}
      {showErrors && Object.keys(errors).length > 0 && (
        <p className={sheetStyles.status} aria-live="polite">
          Confira os campos marcados.
        </p>
      )}
      <button
        type="submit"
        form="checkout"
        className={sheetStyles.add}
        disabled={isSending}
      >
        <span>{isSending ? "Enviando…" : "Fazer pedido"}</span>
        <span>{formatPrice(totals.totalCents)}</span>
      </button>
    </>
  );

  return (
    <Sheet labelledBy="checkout-titulo" onClose={onClose} footer={footer}>
      <button type="button" className={styles.back} onClick={onBack}>
        ← Sacola
      </button>
      <h2 id="checkout-titulo" className={sheetStyles.name}>
        Finalizar pedido
      </h2>

      <form id="checkout" className={styles.form} onSubmit={handleSubmit}>
        <section className={styles.section} aria-labelledby="dados-titulo">
          <h3 id="dados-titulo" className={styles.sectionTitle}>
            Seus dados
          </h3>
          <TextField
            id="nome"
            label="Nome"
            autoComplete="name"
            maxLength={120}
            value={form.name}
            onChange={(event) => change("name", event.target.value)}
            error={visibleErrors.name}
          />
          <div className={styles.row}>
            <TextField
              id="telefone"
              label="WhatsApp"
              type="tel"
              autoComplete="tel-national"
              inputMode="tel"
              placeholder="(62) 99999-9999"
              value={form.phone}
              onChange={(event) =>
                change("phone", formatPhone(event.target.value))
              }
              error={visibleErrors.phone}
            />
            <TextField
              id="cpf"
              label="CPF"
              inputMode="numeric"
              placeholder="000.000.000-00"
              hint="Pedido pelo banco para gerar o PIX."
              value={form.cpf}
              onChange={(event) => change("cpf", formatCpf(event.target.value))}
              error={visibleErrors.cpf}
            />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="receber-titulo">
          <h3 id="receber-titulo" className={styles.sectionTitle}>
            Como quer receber?
          </h3>
          <div
            className={styles.toggle}
            role="radiogroup"
            aria-labelledby="receber-titulo"
          >
            {[
              ["delivery", "Entrega"],
              ["pickup", "Retirar no balcão"],
            ].map(([value, label]) => (
              <label key={value} className={styles.toggleOption}>
                <input
                  type="radio"
                  name="receber"
                  value={value}
                  checked={form.fulfillment === value}
                  onChange={() => change("fulfillment", value)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {visibleErrors.fulfillment && (
            <p className={styles.error}>{visibleErrors.fulfillment}</p>
          )}

          {form.fulfillment === "delivery" && (
            <DeliveryFields
              form={form}
              errors={visibleErrors}
              delivery={delivery}
              choice={choice}
              onChange={change}
              onPickup={() => change("fulfillment", "pickup")}
            />
          )}
        </section>

        <section className={styles.section} aria-label="Resumo">
          <Summary totals={totals} fulfillment={form.fulfillment} />
        </section>
      </form>
    </Sheet>
  );
}
