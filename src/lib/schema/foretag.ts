import { z } from 'zod';
import { Hexfarg, Organisationsnummer } from './primitives';

export const Adress = z.object({
	gata: z.string(),
	postnummer: z.string().regex(/^\d{3} \d{2}$/, 'Postnummer ska skrivas NNN NN'),
	ort: z.string()
});

export const Foretag = z.object({
	schemaVersion: z.literal(1),
	/** Srf: org.nr ska stå på specifikationen så att den anställda kan se vem som betalat ut. */
	organisationsnummer: Organisationsnummer,
	namn: z.string().min(1),
	adress: Adress,
	kontakt: z.object({
		epost: z.email().nullable(),
		telefon: z.string().nullable()
	}),
	branding: z.object({
		/** Filnamn relativt data/assets/. */
		logoFil: z.string().nullable(),
		accentFarg: Hexfarg.default('#1f2937')
	}),
	/**
	 * Arbetsgivaravgifter dras aldrig från den anställda och Srf utesluter dem ur standarden —
	 * total kostnad rymmer även pension och försäkring som inte går att räkna fram enkelt.
	 * Av som förval.
	 */
	visaArbetsgivarkostnad: z.boolean().default(false)
});

export type Foretag = z.infer<typeof Foretag>;
export type Adress = z.infer<typeof Adress>;
