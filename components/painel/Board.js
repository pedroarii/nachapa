import { useEffect, useState } from "react";
import { useBoard } from "hooks/useBoard.js";
import { columnsFor } from "lib/board.js";
import OrderCard from "./OrderCard.js";
import styles from "./board.module.css";

const CLOCK_MS = 30_000;

export default function Board({ initialOrders }) {
  const { orders, notice, busyId, advance } = useBoard(initialOrders);
  const [now, setNow] = useState(() => new Date());

  // O tempo de cada pedido ("12 min") anda sozinho.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      {notice && (
        <p className={styles.notice} role="alert">
          {notice}
        </p>
      )}
      <div className={styles.board}>
        {columnsFor(orders).map((column) => (
          <section
            key={column.status}
            className={styles.column}
            data-status={column.status}
            aria-labelledby={`coluna-${column.status}`}
          >
            <h2 id={`coluna-${column.status}`} className={styles.columnTitle}>
              {column.title}
              <span className={styles.count}>{column.orders.length}</span>
            </h2>
            {column.orders.length === 0 ? (
              <p className={styles.empty}>Nenhum pedido.</p>
            ) : (
              column.orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  busy={busyId === order.id}
                  onAdvance={advance}
                />
              ))
            )}
          </section>
        ))}
      </div>
    </>
  );
}
