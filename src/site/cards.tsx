import { Link } from "react-router-dom";
import { fecha, Row } from "@/lib/db";

export const upcoming = (events: Row[]) =>
  events.filter((e) => e.status === "publicado" && new Date(e.starts_at).getTime() > Date.now() - 6 * 3600e3);

export const PostCard = ({ post, ministries }: { post: Row; ministries: Row[] }) => {
  const m = ministries.find((x) => x.id === post.ministry_id);
  return (
    <Link to={`/blog/${post.slug}`} className="card">
      {post.image_url && <img src={post.image_url} alt="" loading="lazy" />}
      <div className="card-body">
        {m && <span className="pill">{m.name}</span>}
        <span className="meta">{fecha(post.created_at)}</span>
        <h3>{post.title}</h3>
        <p>{post.excerpt}</p>
        <span className="card-link">Leer más</span>
      </div>
    </Link>
  );
};

export const EventCard = ({ event }: { event: Row }) => {
  const at = new Date(event.starts_at);
  const part = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString("es-PE", o).replace(".", "");
  return (
    <article className="card event">
      {event.image_url && <img src={event.image_url} alt="" loading="lazy" />}
      <div className="event-row">
        <time className="date-chip" dateTime={event.starts_at} aria-label={fecha(event.starts_at, true)}>
          <span>{part({ weekday: "short" })}</span><b>{part({ day: "2-digit" })}</b><span>{part({ month: "short" })}</span>
        </time>
        <div>
          <h3>{event.title}</h3>
          <span className="meta">{at.toLocaleTimeString("es-PE", { hour: "numeric", minute: "2-digit" })}{event.location ? ` · ${event.location}` : ""}</span>
          {event.description && <p>{event.description}</p>}
        </div>
      </div>
    </article>
  );
};
