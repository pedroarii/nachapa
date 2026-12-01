import { Rubik } from "next/font/google";
import "styles/globals.css";

const body = Rubik({
  subsets: ["latin"],
  display: "swap",
});

export default function App({ Component, pageProps }) {
  return (
    <>
      <style jsx global>{`
        :root {
          --font-body: ${body.style.fontFamily};
        }
      `}</style>
      <Component {...pageProps} />
    </>
  );
}
