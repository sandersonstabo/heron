import { Option } from "effect";
import { marked } from "marked";
import source from "../../../../src/tool/codes.md?raw";
import { example_of, messages_in, type Example, type Kind, type Message } from "#lib/messages/codes.ts";
import { terminal_markup } from "#lib/terminal.ts";
import { tokens_of } from "#lib/heron/tokens.ts";
import { markup_of } from "#lib/markup.ts";
import { chapter_for, group_order } from "../../messages/groups.ts";

const reports: Readonly<Record<string, string>> = import.meta.glob("/src/messages/reports/*.txt", {
  query: "?raw",
  import: "default",
  eager: true,
});

const messages = messages_in(source);

const by_code = new Map(messages.map((message) => [message.code, message]));

const href_of = ({ kind, code }: Message): string => `/${kind}/${code}/`;

export const message_href = (code: string): Option.Option<string> => Option.map(Option.fromNullishOr(by_code.get(code)), href_of);

export const report_markup = (text: string): string => terminal_markup(text, message_href);

const inline = (text: string): string => marked.parseInline(text, { async: false });

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const listed = (message: Message) => ({ code: message.code, href: href_of(message), means: inline(message.means) });

export const groups_of = (kind: Kind) =>
  group_order
    .map((group) => ({ title: sentence(group), messages: messages.filter((message) => message.kind === kind && message.group === group).map(listed) }))
    .filter((group) => group.messages.length > 0);

export const every_message = messages.map((message) => ({ ...listed(message), kind: message.kind }));

const shown = ({ command, source: text }: Example) => ({
  command: `heron ${command}`,
  text,
  markup: markup_of(tokens_of(text.trimEnd())),
});

export const message_page = (kind: Kind, code: string) =>
  Option.map(
    Option.filter(Option.fromNullishOr(by_code.get(code)), (message) => message.kind === kind),
    (message) => ({
      code: message.code,
      kind,
      group: sentence(message.group),
      means: inline(message.means),
      fix: inline(sentence(message.fix)),
      wrong: Option.getOrNull(Option.map(example_of(message, "wrong"), shown)),
      right: Option.getOrNull(Option.map(example_of(message, "right"), shown)),
      report: Option.getOrNull(Option.map(Option.fromNullishOr(reports[`/src/messages/reports/${message.code}.txt`]), report_markup)),
      chapter: chapter_for(message.group),
      others: messages.filter(({ group, code: other }) => group === message.group && other !== code).map(listed),
    }),
  );

export const message_places = (kind: Kind) => messages.filter((message) => message.kind === kind).map(({ code }) => ({ code }));
