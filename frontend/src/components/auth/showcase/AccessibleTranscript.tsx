import React from 'react';
import { ShowcaseChapter, getChapterSource } from './content';

interface AccessibleTranscriptProps {
  chapters: ShowcaseChapter[];
}

/**
 * Visually hidden plain-text transcript mirroring every showcase chapter in reading order.
 * Keeps screen readers fully informed while the animated code canvas stays `aria-hidden`.
 */
export const AccessibleTranscript: React.FC<AccessibleTranscriptProps> = ({ chapters }) => {
  return (
    <div className="sr-only" data-testid="showcase-accessible-transcript">
      <h2>Codebase Memory AI feature showcase</h2>
      <ol>
        {chapters.map((chapter) => (
          <li key={chapter.id}>
            <h3>
              {chapter.title} ({chapter.fileName})
            </h3>
            <p>{chapter.description}</p>
            <pre>{getChapterSource(chapter)}</pre>
          </li>
        ))}
      </ol>
    </div>
  );
};
