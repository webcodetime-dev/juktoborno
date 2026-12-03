-- Story groups can be shown on the home page reel ("home") or as cards on the About page ("about").
ALTER TABLE public.section_groups ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT 'home'
  CHECK (placement IN ('home', 'about'));
