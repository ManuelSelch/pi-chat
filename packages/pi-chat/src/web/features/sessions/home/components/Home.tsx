import type { ReactNode } from "react";
import styles from "./Home.module.css";

export function Home({ children }: { children?: ReactNode }) {
  return <section aria-label="Session activity" className={styles.page}>{children}</section>;
}
