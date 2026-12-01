import { useMemo } from "react";
import { useActiveSection } from "hooks/useActiveSection.js";
import styles from "./menu.module.css";

export function sectionId(category) {
  return `categoria-${category.id}`;
}

export default function CategoryNav({ categories }) {
  const ids = useMemo(() => categories.map(sectionId), [categories]);
  const activeId = useActiveSection(ids);

  return (
    <nav className={styles.nav} aria-label="Categorias do cardápio">
      <ul className={styles.navList}>
        {categories.map((category) => {
          const id = sectionId(category);
          return (
            <li key={category.id}>
              <a
                href={`#${id}`}
                className={styles.navLink}
                aria-current={id === activeId ? "location" : undefined}
              >
                {category.name}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
