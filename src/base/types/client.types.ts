import { z } from 'zod';

/**
 * Client data shared by every application: the employer clients, their schemes and the scheme members that appear
 * in health and wealth, retirement, scoping and survey apps alike. Lives in tests/data/<env>/shared/clients.json.
 * Only test identities belong here, never real personal data.
 */
export const SCHEME_TYPES = ['health', 'wealth', 'retirement', 'protection', 'survey'] as const;

export const SchemeSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(SCHEME_TYPES),
});

export const ClientSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  schemes: z.array(SchemeSchema).default([]),
});
export type Client = z.infer<typeof ClientSchema>;

export const MemberSchema = z.strictObject({
  memberNumber: z.string().min(1),
  clientId: z.string().min(1),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  /** Schemes the member belongs to (ids from the client's schemes). */
  schemes: z.array(z.string()).default([]),
});
export type Member = z.infer<typeof MemberSchema>;

export const ClientDataSchema = z
  .strictObject({
    _help: z.string().optional(),
    clients: z.array(ClientSchema).min(1),
    members: z.array(MemberSchema).default([]),
  })
  .superRefine((data, ctx) => {
    const clients = new Map(data.clients.map((c) => [c.id, c]));
    data.members.forEach((m, i) => {
      const client = clients.get(m.clientId);
      if (!client)
        ctx.addIssue({
          code: 'custom',
          path: ['members', i, 'clientId'],
          message: `unknown client '${m.clientId}'`,
        });
      for (const s of m.schemes) {
        if (client && !client.schemes.some((x) => x.id === s)) {
          ctx.addIssue({
            code: 'custom',
            path: ['members', i, 'schemes'],
            message: `scheme '${s}' is not a scheme of client '${m.clientId}'`,
          });
        }
      }
    });
  });
export type ClientData = z.infer<typeof ClientDataSchema>;

/** Lookups over the shared client data, with errors that name what is missing. */
export class ClientDirectory {
  constructor(readonly data: ClientData) {}

  client(id: string): Client {
    const client = this.data.clients.find((c) => c.id === id);
    if (!client)
      throw new Error(`Unknown client '${id}'. Known: ${this.data.clients.map((c) => c.id).join(', ')}`);
    return client;
  }

  member(memberNumber: string): Member {
    const member = this.data.members.find((m) => m.memberNumber === memberNumber);
    if (!member) throw new Error(`Unknown member '${memberNumber}' in shared client data.`);
    return member;
  }

  membersOf(clientId: string, schemeType?: (typeof SCHEME_TYPES)[number]): Member[] {
    const client = this.client(clientId);
    const schemeIds = new Set(
      client.schemes.filter((s) => !schemeType || s.type === schemeType).map((s) => s.id),
    );
    return this.data.members.filter(
      (m) => m.clientId === clientId && (!schemeType || m.schemes.some((s) => schemeIds.has(s))),
    );
  }
}
