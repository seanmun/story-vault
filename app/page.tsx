import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

const steps = [
  [
    "Tell a story",
    "Who taught you to cook? Pick a question or start with a memory of your own. Tap the seal and speak at your own pace.",
  ],
  [
    "Read your letter",
    "Listen back before you save. We use AI to turn your recording into a letter and keep your original voice alongside it.",
  ],
  [
    "Make a film",
    "Choose the illustrations for each scene. Your own recording narrates the film, right down to the pauses and the laughter.",
  ],
];

export default function HomePage() {
  return (
    <div className="tp-studio tp-public">
      <section className="tp-hero tp-intro">
        <Image fill unoptimized preload src="/memories/lake.webp" alt="" />
        <div>
          <h1>
            Your stories.
            <br />
            <i>In your voice.</i>
          </h1>
          <p>
            Record a memory and turn it into a letter or an illustrated film for
            your family.
          </p>
          <Link className="tp-seal" href="/signup">
            <Image
              src="/memories/wax.webp"
              width={105}
              height={105}
              unoptimized
              alt=""
            />
            <span>
              <strong>
                Tell your first story <ArrowRight size={19} />
              </strong>
              <small>Private until you share</small>
            </span>
          </Link>
        </div>
      </section>
      <section className="tp-shelf tp-how" id="how">
        <h2>How it works</h2>
        <div className="tp-grid">
          {steps.map(([title, copy], i) => (
            <article key={title}>
              <div className="tp-photo">
                <Image
                  fill
                  unoptimized
                  src={"/memories/" + i + ".webp"}
                  alt=""
                />
              </div>
              <h3>
                <span>0{i + 1}</span>
                {title}
              </h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
        <Link href="/signup" className="tp-cta">
          Start a letter <ArrowRight size={18} />
        </Link>
      </section>
    </div>
  );
}
