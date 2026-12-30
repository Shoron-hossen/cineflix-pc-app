import { memo } from "react";
import { imgUrl } from "../utils/api";

const CastMember = memo(function CastMember({ person }) {
  const name = person.name || "Unknown";
  const character = person.character || "";
  const photo = person.profile_path;

  return (
    <div className="cast-member">
      <div className="cast-avatar">
        {photo ? (
          <img src={imgUrl(photo, "w185")} alt={name} loading="lazy" />
        ) : (
          <div className="cast-avatar-placeholder">
            {name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className="cast-name" title={name}>{name}</div>
      {character && (
        <div className="cast-character" title={character}>{character}</div>
      )}
    </div>
  );
});

export default function CastRow({ cast }) {
  if (!cast || cast.length === 0) return null;

  return (
    <div className="cast-row-wrapper" style={{ position: "relative" }}>
      <div className="cast-row">
        {cast.slice(0, 20).map((person) => (
          <CastMember key={person.credit_id || person.id} person={person} />
        ))}
      </div>
    </div>
  );
}
