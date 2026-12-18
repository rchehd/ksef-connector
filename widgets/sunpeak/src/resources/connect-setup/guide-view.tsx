import type { Copy } from '../../copy';

export interface Shot {
  src: string;
  width: number;
  height: number;
  marks: { x: number; y: number; w: number; h: number; n: number }[];
  notes: (keyof Copy)[];
}

export function GuideView({ shots, t }: { shots: Shot[]; t: Copy }) {
  const counts = shots.map((_, index) => shots.slice(0, index).reduce((sum, shot) => sum + shot.notes.length, 0));

  return <>
    {shots.map((shot, index) => <figure className="mt-2 mb-3" key={index}>
      <div className="position-relative border rounded overflow-hidden">
        <img className="d-block w-100 h-auto" src={shot.src} width={shot.width} height={shot.height} alt={t[shot.notes[shot.notes.length - 1]]} />
        {shot.marks.map((mark, key) => <span key={key} className="position-absolute border border-2 border-danger rounded"
          style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: `${mark.w}%`, height: `${mark.h}%` }}>
          <span className="position-absolute top-50 end-100 translate-middle-y me-1 badge rounded-pill bg-danger">{mark.n}</span>
        </span>)}
      </div>
      <figcaption className="small mt-2">
        {shot.notes.map((note, key) => <div className="d-flex align-items-start gap-2 mb-1" key={note}>
          <span className="badge rounded-pill bg-danger mt-1">{counts[index] + key + 1}</span><span>{t[note]}</span>
        </div>)}
      </figcaption>
    </figure>)}
  </>;
}
