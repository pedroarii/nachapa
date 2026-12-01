import { Archivo, Luckiest_Guy } from "next/font/google";
import "styles/globals.css";

const display = Luckiest_Guy({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const body = Archivo({
  subsets: ["latin"],
  display: "swap",
});

export default function App({ Component, pageProps }) {
  return (
    <>
      <style jsx global>{`
        :root {
          --font-display: ${display.style.fontFamily};
          --font-body: ${body.style.fontFamily};
        }
      `}</style>
      <Component {...pageProps} />
    </>
  );
}
