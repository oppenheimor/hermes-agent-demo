import Link from "next/link";

export default function HomePage() {
  return (
    <main className="homeShell">
      <section className="homeHero">
        <p>Hermes as the middle layer</p>
        <h1>Two agent surfaces, one Hermes runtime.</h1>
        <div className="homeActions">
          <Link href="/chat">Open chat</Link>
          <Link href="/tools">Open tools</Link>
        </div>
      </section>

      <section className="homeGrid">
        <article>
          <span>01</span>
          <h2>Plain chat</h2>
          <p>Browser messages go to Hermes Gateway, then assistant deltas stream back.</p>
        </article>
        <article>
          <span>02</span>
          <h2>Tool calls</h2>
          <p>Domain events are rendered as an execution timeline beside the chat transcript.</p>
        </article>
      </section>
    </main>
  );
}
