// The account page, server side: the step `settings`, as a menu and a page for each of its rows.
import {
  accessOf,
  accountErrorOf,
  accountMessages,
  accountRowsOf,
  accountViewOf,
  addableKinds,
  addressesOf,
  dateOf,
  deviceOf,
  isPasswordRefusal,
  lastUsedOf,
  messages,
  providerLabel,
  sectionOfWay,
  settingsErrorOf,
  settingsFieldsOf,
  settingsMessages,
  clientFlowMessages,
  type AccountSection,
  type AccountView,
  type BrowserFlow,
  type Identifier,
  type IdentifierForm,
  type PhoneCountry,
  type ProviderLooks,
  type TraitWords,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { PasswordForm } from './flow-account-forms.js';
import { EmailCodeForm, PhoneCodeForm } from './flow-code-forms.js';
import { reportFlowError } from './flow-code-steps.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { drawnWays } from './flow-page.js';
import { FlowNews } from './flow-providers.js';
import { TraitsForm } from './flow-second-step-forms.js';
import { report } from './upstream.js';
import './flow-codes.css';
import './flow-settings.css';

/** What auth-engine asks for unless a Tenant asks for more. */
const usualMinLength = 8;

export interface AccountProps {
  flow: BrowserFlow;
  look: Look;
  /** The id of the flow, and what the address of the page says beside it. */
  query: { id: string; section: unknown; form: unknown };
  traitWords: TraitWords | undefined;
  defaultCountry: PhoneCountry | undefined;
  providers: ProviderLooks;
}

const offers = (flow: BrowserFlow, way: BrowserFlow['methods'][number]['method']) =>
  flow.methods.some(({ method }) => method === way);

/** An address of this page, of the same flow. */
const addressOf = (id: string, section: AccountSection | 'menu', form?: string) =>
  `?flow=${id}&section=${section}${form ? `&form=${encodeURIComponent(form)}` : ''}`;

export function Account(props: AccountProps) {
  const { flow, query } = props;
  drawnWays(flow, Object.keys(sectionOfWay));
  const view = accountViewOf(flow, query);
  switch (view.section) {
    case 'details':
      return <Details {...props} view={view} />;
    case 'identifiers':
      return view.form ? (
        <IdentifierForms {...props} view={view} form={view.form} />
      ) : (
        <Identifiers {...props} view={view} />
      );
    case 'password':
      return <Password {...props} view={view} />;
    case 'second-factor':
      return <SecondFactorSection {...props} view={view} />;
    case 'providers':
      return <Providers {...props} view={view} />;
    case 'devices':
      return <Devices {...props} view={view} />;
    case 'applications':
      return <Applications {...props} view={view} />;
    default:
      return <Menu {...props} view={view} />;
  }
}

type Viewed = AccountProps & { view: AccountView };

/** What was wrong, as this page says it. */
function wrong({ flow, view }: Viewed, minLength?: number) {
  if (!view.error) return undefined;
  const said = accountErrorOf({ ...flow, error: view.error }, minLength);
  if (said) reportFlowError(flow);
  return said;
}

/**
 * One page: what was done or refused, then its content, then the way back. The heading is read
 * with what was said, and takes the focus on a page that was chosen by a link.
 */
function Page({
  flow,
  look,
  query,
  view,
  heading,
  lead = '',
  message,
  field = false,
  news,
  back = true,
  children,
}: Viewed & {
  heading: string;
  lead?: string;
  /** What was wrong and is said over the content. */
  message?: string | undefined;
  /** Whether a field has the focus. */
  field?: boolean;
  /** In place of the words of the `notice`. */
  news?: string | undefined;
  back?: boolean;
  children?: ReactNode;
}) {
  const { language } = flow;
  const own = accountMessages[language];
  const told =
    news ??
    (view.notice === 'saved'
      ? settingsMessages[language].saved
      : view.notice && own.notices[view.notice]);
  const focusOn = field
    ? undefined
    : message
      ? 'flow-message'
      : told
        ? 'flow-notice'
        : query.section === undefined
          ? undefined
          : '';
  return (
    <Card
      language={language}
      heading={heading}
      lead={lead}
      {...(focusOn === undefined ? {} : { focusOn })}
      {...look}
    >
      <FlowNews>{told}</FlowNews>
      {/* There from the start, so that the field with the focus can be described by it. */}
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      {children}
      {back ? (
        <div className="ae-links">
          <a className="ae-link" href={addressOf(query.id, 'menu')}>
            {own.back}
          </a>
        </div>
      ) : null}
    </Card>
  );
}

/** A button that takes a way of the flow, as a plain form. */
function Act({
  flow,
  method,
  fields = {},
  className = 'ae-mini',
  describedBy,
  children,
}: {
  flow: BrowserFlow;
  method: string;
  fields?: Record<string, string>;
  className?: 'ae-mini' | 'ae-mini ae-danger' | 'ae-submit';
  /** The id of what it is a button of. */
  describedBy?: string;
  children: ReactNode;
}) {
  return (
    <FlowForm action={flow.action} csrfToken={flow.csrf_token} method={method}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <FlowSubmit className={className} describedBy={describedBy}>
        {children}
      </FlowSubmit>
    </FlowForm>
  );
}

function Row({
  id,
  name,
  tag,
  quiet = false,
  line,
  children,
}: {
  /** The id of the name, by which the buttons of the row are told apart. */
  id: string;
  name: string;
  tag?: string | undefined;
  quiet?: boolean;
  line?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <li>
      <div className="ae-what">
        <span>
          <b id={id}>{name}</b>
          {tag ? (
            <>
              {' '}
              <span className={quiet ? 'ae-tag ae-quiet' : 'ae-tag'}>{tag}</span>
            </>
          ) : null}
        </span>
        {line ? <small>{line}</small> : null}
      </div>
      <div className="ae-acts">{children}</div>
    </li>
  );
}

function providerName(name: string, looks: ProviderLooks) {
  const kind = name === 'google' || name === 'github' ? name : 'oidc';
  return providerLabel({ name, kind }, looks);
}

/** The line under the name of a row of the menu: what the person has. */
function lineOf(section: AccountSection, props: AccountProps): string {
  const { flow, traitWords, providers } = props;
  const own = accountMessages[flow.language];
  switch (section) {
    case 'details':
      return settingsFieldsOf(flow, traitWords)
        .flatMap(({ control, value }) =>
          control.kind === 'input' && control.type === 'text' && value ? [value] : [],
        )
        .slice(0, 2)
        .join(' ');
    case 'identifiers': {
      const count = (kind: Identifier['kind']) =>
        (flow.identifiers ?? []).filter((one) => one.kind === kind).length;
      const lines = [
        count('email') ? own.emailCount(count('email')) : '',
        count('phone') ? own.phoneCount(count('phone')) : '',
      ].filter(Boolean);
      return lines.join(' · ') || own.noIdentifiers;
    }
    case 'password':
      return flow.password_set ? own.passwordSet : own.passwordNotSet;
    case 'second-factor':
      return flow.second_factor?.enrolled
        ? own.secondFactorOn(flow.second_factor.recovery_codes_left)
        : own.secondFactorOff;
    case 'providers':
      return (
        (flow.external_identities ?? [])
          .map(({ provider }) => providerName(provider, providers))
          .join(', ') || own.noLinked
      );
    case 'devices':
      return own.deviceCount(flow.sessions?.length ?? 0, flow.sessions_more ?? false);
    case 'applications':
      return own.appCount(flow.consents?.length ?? 0);
  }
}

function Menu(props: Viewed) {
  const { flow, query } = props;
  const own = accountMessages[flow.language];
  const rows = accountRowsOf(flow);
  return (
    <Page
      {...props}
      heading={own.heading}
      message={wrong(props)?.message}
      news={rows.length === 0 ? settingsMessages[flow.language].nothingToChange : undefined}
      back={false}
    >
      <ul className="ae-menu">
        {rows.map((section) => {
          const line = lineOf(section, props);
          return (
            <li key={section}>
              {/* A plain <a>: the page of a section is drawn by the server. */}
              <a href={addressOf(query.id, section)}>
                <span className="ae-what">
                  <b>{own.sections[section]}</b> {line ? <small>{line}</small> : null}
                </span>
                <i aria-hidden="true">›</i>
              </a>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

function Details(props: Viewed) {
  const { flow, view, traitWords } = props;
  const { language } = flow;
  const words = settingsMessages[language];
  const fields = settingsFieldsOf(flow, traitWords);
  const { refused, message } = view.error
    ? settingsErrorOf({ ...flow, error: view.error }, fields)
    : {};
  // The code alone, and never what was typed.
  if (message) {
    report(`A settings flow was answered with "${view.error!.code.replace(/[^\w]/g, '')}".`);
  }
  const nothing = fields.length === 0;
  const { email, phone } = addressesOf(flow.identifiers ?? []);

  return (
    <Page
      {...props}
      heading={accountMessages[language].sections.details}
      message={message}
      field={refused !== undefined}
      news={nothing && !view.notice ? words.nothingToChange : undefined}
    >
      {email || phone ? (
        <dl className="ae-account">
          {email ? (
            <div>
              <dt>{messages[language].email}</dt>
              <dd>{email}</dd>
            </div>
          ) : null}
          {phone ? (
            <div>
              <dt>{words.phone}</dt>
              <dd>{phone}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {nothing ? null : (
        // Drawn anew for each save, so that the fields are never those of another `csrf_token`.
        <TraitsForm
          key={flow.csrf_token}
          language={language}
          action={flow.action}
          csrfToken={flow.csrf_token}
          traits={{ fields, refused }}
          submit={words.save}
        />
      )}
    </Page>
  );
}

function Identifiers(props: Viewed) {
  const { flow, query } = props;
  const own = accountMessages[flow.language];
  const identifiers = flow.identifiers ?? [];
  const addable = addableKinds(flow);
  const verified = identifiers.filter((one) => one.verified);
  // Only where it cannot be refused for what the page knows: a Primary Identifier while there is
  // another of its kind, and the only way in that is left, always are.
  const removable = (one: Identifier) =>
    offers(flow, 'remove_identifier') &&
    (!one.verified ||
      (!(one.primary && verified.some((other) => other !== one && other.kind === one.kind)) &&
        (verified.length > 1 || Boolean(flow.external_identities?.length))));

  return (
    <Page {...props} heading={own.sections.identifiers} message={wrong(props)?.message}>
      {identifiers.length === 0 ? <p className="ae-text">{own.noIdentifiers}</p> : null}
      <ul className="ae-rows">
        {identifiers.map((one) => {
          const id = `row-${one.id}`;
          const kind = one.kind === 'email' ? own.email : own.phone;
          return (
            <Row
              key={one.id}
              id={id}
              name={one.value}
              tag={one.primary ? own.primary : one.verified ? undefined : own.notVerified}
              quiet={!one.verified}
              line={
                one.primary && one.kind === 'email' ? `${kind} · ${own.messagesHere}` : kind
              }
            >
              {one.verified && !one.primary && offers(flow, 'make_primary') ? (
                <Act
                  flow={flow}
                  method="make_primary"
                  fields={{ identifier_id: one.id }}
                  describedBy={id}
                >
                  {own.makePrimary}
                </Act>
              ) : null}
              {one.verified && addable.includes(one.kind) ? (
                <a
                  className="ae-mini"
                  href={addressOf(query.id, 'identifiers', one.id)}
                  aria-describedby={id}
                >
                  {own.change}
                </a>
              ) : null}
              {!one.verified && addable.includes(one.kind) ? (
                // Adding it again sends a new code.
                <Act
                  flow={flow}
                  method="add_identifier"
                  fields={{ [one.kind]: one.value }}
                  describedBy={id}
                >
                  {own.verify}
                </Act>
              ) : null}
              {removable(one) ? (
                <Act
                  flow={flow}
                  method="remove_identifier"
                  fields={{ identifier_id: one.id }}
                  className="ae-mini ae-danger"
                  describedBy={id}
                >
                  {own.remove}
                </Act>
              ) : null}
            </Row>
          );
        })}
      </ul>
      {addable.length > 0 ? (
        <div className="ae-acts">
          {addable.map((kind) => (
            <a key={kind} className="ae-mini" href={addressOf(query.id, 'identifiers', kind)}>
              {kind === 'email' ? own.addEmail : own.addPhone}
            </a>
          ))}
        </div>
      ) : null}
    </Page>
  );
}

/** The page that adds an Identifier, or changes the one of a row. */
function IdentifierForms(props: Viewed & { form: IdentifierForm }) {
  const { flow, query, view, form, defaultCountry } = props;
  const { language, action, csrf_token: csrfToken } = flow;
  const own = accountMessages[language];
  const { kind, replaces } = form;
  const byEmail = kind === 'email';
  const said = wrong(props);
  const field = said?.field === kind ? said.message : undefined;
  const message = field ? undefined : said?.message;
  const heading = replaces
    ? byEmail
      ? own.changeEmail
      : own.changePhone
    : byEmail
      ? own.addEmail
      : own.addPhone;
  const lead = replaces
    ? (byEmail ? own.changeEmailLead : own.changePhoneLead)(replaces.value)
    : byEmail
      ? own.addEmailLead
      : own.addPhoneLead;
  const posted = {
    language,
    action,
    csrfToken,
    method: 'add_identifier',
    // Only a change sends it: sent empty it counts as sent, and is refused.
    ...(replaces ? { hidden: { replaces: replaces.id } } : {}),
    ...(replaces ? { label: byEmail ? own.newEmail : own.newPhone } : {}),
  };
  const cancel = (
    <div className="ae-links">
      <a className="ae-link" href={addressOf(query.id, 'identifiers')}>
        {clientFlowMessages[language].cancel}
      </a>
    </div>
  );
  const focused = view.error !== undefined && said !== undefined;

  // The form of a phone number has its own box for what concerns the whole of it.
  if (!byEmail) {
    return (
      <Card
        language={language}
        heading={heading}
        lead={lead}
        {...(focused || query.section === undefined ? {} : { focusOn: '' })}
        {...props.look}
      >
        <PhoneCodeForm
          key={`${action} ${replaces?.id ?? ''}`}
          {...posted}
          flowId={query.id}
          phone={view.typed ?? ''}
          error={field}
          message={message}
          focused={focused}
          defaultCountry={defaultCountry}
        />
        {cancel}
      </Card>
    );
  }
  return (
    <Page {...props} heading={heading} lead={lead} message={message} field={focused} back={false}>
      <EmailCodeForm
        key={`${action} ${replaces?.id ?? ''}`}
        {...posted}
        autoComplete="email"
        email={view.typed ?? ''}
        error={field}
        focused={focused}
        describedBy={message ? 'flow-message' : undefined}
      />
      {cancel}
    </Page>
  );
}

function Password(props: Viewed) {
  const { flow, view } = props;
  const { language, action, csrf_token: csrfToken } = flow;
  const own = accountMessages[language];
  const change = offers(flow, 'change_password');
  const set = !change && offers(flow, 'set_password');
  const way = flow.methods.find(
    ({ method }) => method === (change ? 'change_password' : 'set_password'),
  );
  const minLength =
    way?.fields.find(({ name }) => name === 'password')?.min_password_length ?? usualMinLength;
  const said = wrong(props, minLength);
  const current = said?.field === 'current_password' ? said.message : undefined;
  const refused =
    said?.field === 'password' && view.error
      ? isPasswordRefusal(view.error.code)
        ? view.error.code
        : // A field that was sent empty is as short as one can be.
          'password_too_short'
      : undefined;
  const message = current || refused ? undefined : said?.message;
  const { email } = addressesOf(flow.identifiers ?? []);

  return (
    <Page
      {...props}
      heading={change ? own.changePassword : set ? own.setPassword : own.sections.password}
      lead={
        change
          ? own.changePasswordLead
          : set
            ? own.setPasswordLead(email)
            : flow.password_set
              ? own.passwordSet
              : own.needsEmail
      }
      message={message}
      field={current !== undefined || refused !== undefined}
    >
      {change || set ? (
        <PasswordForm
          key={`${csrfToken} ${change}`}
          language={language}
          action={action}
          csrfToken={csrfToken}
          change={change}
          username={email}
          minLength={minLength}
          currentError={current}
          refusal={refused}
          describedBy={message ? 'flow-message' : undefined}
        />
      ) : null}
    </Page>
  );
}

function SecondFactorSection(props: Viewed) {
  const { flow, look } = props;
  const { language } = flow;
  const own = accountMessages[language];
  const factor = flow.second_factor;
  const enrolled = factor?.enrolled ?? false;
  const remove = offers(flow, 'remove_second_factor');
  const add = offers(flow, 'add_second_factor');
  const lead = enrolled
    ? factor?.policy === 'required' && !remove
      ? own.required(look.appName)
      : ''
    : add
      ? own.addAppLead
      : own.secondFactorOff;

  return (
    <Page
      {...props}
      heading={own.sections['second-factor']}
      lead={lead}
      message={wrong(props)?.message}
    >
      {enrolled ? (
        <ul className="ae-rows">
          <Row
            id="row-app"
            name={own.app}
            line={
              factor?.enrolled_at ? own.addedOn(dateOf(factor.enrolled_at, language)) : undefined
            }
          >
            {remove ? (
              <Act
                flow={flow}
                method="remove_second_factor"
                className="ae-mini ae-danger"
                describedBy="row-app"
              >
                {own.stopUsing}
              </Act>
            ) : null}
          </Row>
          <Row
            id="row-codes"
            name={own.recoveryCodes}
            line={own.codesLeft(factor?.recovery_codes_left ?? 0)}
          >
            {offers(flow, 'new_recovery_codes') ? (
              <Act flow={flow} method="new_recovery_codes" describedBy="row-codes">
                {own.newCodes}
              </Act>
            ) : null}
          </Row>
        </ul>
      ) : add ? (
        <Act flow={flow} method="add_second_factor" className="ae-submit">
          {own.addApp}
        </Act>
      ) : null}
    </Page>
  );
}

function Providers(props: Viewed) {
  const { flow, providers: looks } = props;
  const { language } = flow;
  const own = accountMessages[language];
  const linked = flow.external_identities ?? [];
  const more = offers(flow, 'link_provider') ? (flow.providers ?? []) : [];

  return (
    <Page
      {...props}
      heading={own.sections.providers}
      lead={linked.length + more.length > 0 ? own.providersLead : own.noLinked}
      message={wrong(props)?.message}
    >
      <ul className="ae-rows">
        {linked.map((one, at) => (
          <Row
            key={one.id}
            id={`row-linked-${at}`}
            name={providerName(one.provider, looks)}
            line={one.email ?? one.name}
          >
            {offers(flow, 'remove_provider') ? (
              <Act
                flow={flow}
                method="remove_provider"
                fields={{ external_identity_id: one.id }}
                className="ae-mini ae-danger"
                describedBy={`row-linked-${at}`}
              >
                {own.unlink}
              </Act>
            ) : null}
          </Row>
        ))}
        {more.map((one, at) => (
          <Row
            key={one.name}
            id={`row-provider-${at}`}
            name={providerLabel(one, looks)}
            line={own.notLinked}
          >
            <Act
              flow={flow}
              method="link_provider"
              fields={{ provider: one.name }}
              describedBy={`row-provider-${at}`}
            >
              {own.link}
            </Act>
          </Row>
        ))}
      </ul>
    </Page>
  );
}

function Devices(props: Viewed) {
  const { flow } = props;
  const { language } = flow;
  const own = accountMessages[language];
  const now = Date.now();

  return (
    <Page
      {...props}
      heading={own.sections.devices}
      lead={own.devicesLead}
      message={wrong(props)?.message}
    >
      <ul className="ae-rows">
        {(flow.sessions ?? []).map((one) => {
          const id = `row-${one.id}`;
          return (
            <Row
              key={one.id}
              id={id}
              name={deviceOf(one.user_agent, language)}
              tag={one.current ? own.thisDevice : undefined}
              line={[lastUsedOf(one.last_used_at, language, now), one.ip_address]
                .filter(Boolean)
                .join(' · ')}
            >
              {!one.current && offers(flow, 'end_session') ? (
                <Act
                  flow={flow}
                  method="end_session"
                  fields={{ session_id: one.id }}
                  describedBy={id}
                >
                  {own.signOut}
                </Act>
              ) : null}
            </Row>
          );
        })}
      </ul>
      {flow.sessions_more ? <p className="ae-text">{own.sessionsMore}</p> : null}
      {offers(flow, 'end_all_sessions') ? (
        <div className="ae-acts">
          <Act flow={flow} method="end_all_sessions" className="ae-mini ae-danger">
            {own.signOutAll}
          </Act>
        </div>
      ) : null}
    </Page>
  );
}

function Applications(props: Viewed) {
  const { flow } = props;
  const { language } = flow;
  const own = accountMessages[language];
  const consents = flow.consents ?? [];

  return (
    <Page
      {...props}
      heading={own.sections.applications}
      lead={consents.length > 0 ? own.applicationsLead : own.noApplications}
      message={wrong(props)?.message}
    >
      <ul className="ae-rows">
        {consents.map((one, at) => (
          <Row
            key={one.client.client_id}
            id={`row-app-${at}`}
            name={one.client.client_name}
            line={`${accessOf(one.scopes, language)} · ${own.allowedOn(
              dateOf(one.granted_at, language),
            )}`}
          >
            {offers(flow, 'revoke_consent') ? (
              <Act
                flow={flow}
                method="revoke_consent"
                fields={{ client_id: one.client.client_id }}
                className="ae-mini ae-danger"
                describedBy={`row-app-${at}`}
              >
                {own.removeAccess}
              </Act>
            ) : null}
          </Row>
        ))}
      </ul>
    </Page>
  );
}
