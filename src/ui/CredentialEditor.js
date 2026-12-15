import { useEffect, useId, useRef, useState } from 'react';

import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Heading,
  InlineCode,
  Input,
  Label,
  Link,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  SpinnerIcon,
  StatusIcon,
  Text
} from '@camunda/design-system';

import ComboBox from './ComboBox';

import useDebouncedValue from './useDebouncedValue';

import useValidation from './useValidation';

import { renderDescription } from './description';

import { getFieldError, isFieldRequired } from '../core/config';

import { buildCredentialValue, CREDENTIAL_REFERENCE_PREFIX } from '../core/credential';

import {
  generateCredentialIdSuffix,
  getCredentialIdError,
  getUniqueCredentialIdentity,
  toRandomCredentialId
} from '../core/credential-id';

import { getFieldGroups, getFieldKey, getVisibleProperties } from '../core/form';

import {
  getMissingSecretReference,
  isIncompleteSecretReference,
  isPlainTextSecretValue,
  isSecretField,
  SECRET_REFERENCE_PREFIX
} from '../core/secret-references';

const TITLES = {
  create: 'Add credential',
  edit: 'Edit credential',
  upgrade: 'Upgrade credential'
};

const SUBMIT_LABELS = {
  create: 'Create and select',
  edit: 'Save',
  upgrade: 'Save'
};

const SECRET_REFERENCE_PLACEHOLDER = `${ SECRET_REFERENCE_PREFIX }SECRET_NAME`;

const SECRET_MANAGEMENT_DOCS_URL = 'https://docs.camunda.io/docs/components/concepts/secrets/';

const EMPTY_CHOICE_LABEL = 'None';

/** how long the input must stay unchanged before it is validated */
const VALIDATION_DELAY = 1000;

const VALIDATION_MESSAGES = {
  ok: 'The connection works with the values you entered.',
  failed: 'The connection failed. Check the values you entered and try again.',
  checking: 'Checking connection',
  waiting: 'Fill in all required fields to check whether the connection works.',
  waitingForSecret: 'Reference an existing secret in each secret field to check whether the connection works.',
  plainText: 'The connection is not checked while a secret field contains plain text. Reference a secret instead.'
};

const VALIDATION_ICON_VARIANTS = {
  ok: 'success',
  failed: 'danger',
  checking: 'info',
  waiting: 'info',
  plainText: 'warning'
};

/**
 * Why the input is not validated. Missing input comes first: advice on secrets
 * only makes sense once everything required is filled in.
 */
function getUnvalidatedState({ inputComplete, hasPlainTextSecret, referencesUnusableSecret }) {
  if (!inputComplete) {
    return { status: 'waiting', message: VALIDATION_MESSAGES.waiting };
  }

  if (hasPlainTextSecret) {
    return { status: 'plainText', message: VALIDATION_MESSAGES.plainText };
  }

  return { status: 'waiting', message: VALIDATION_MESSAGES.waitingForSecret };
}

const EMPTY = {};

const SecretDocsLink = () => (
  <Link inline href={ SECRET_MANAGEMENT_DOCS_URL } target="_blank" rel="noopener noreferrer">Learn more</Link>
);

/**
 * @typedef { import('../host').ConfigurationTemplate } ConfigurationTemplate
 * @typedef { import('../host').ConfigurationInstance } ConfigurationInstance
 * @typedef { import('../host').CredentialValidation } CredentialValidation
 *
 * @typedef { {
 *   displayName: string,
 *   name: string,
 *   values: Object<string, string>
 * } } CredentialEditorResult
 */

/**
 * Dialog to create, edit or upgrade a credential, driven by the properties of
 * a configuration template.
 *
 * @param { {
 *   mode: 'create' | 'edit' | 'upgrade',
 *   configurationTemplate: ConfigurationTemplate|null,
 *   existingCredentials?: ConfigurationInstance[],
 *   initialValues?: Object<string, string>,
 *   loading?: boolean,
 *   secretReferences?: string[]|null,
 *   displayName?: string,
 *   credentialName?: string|null,
 *   onSubmit: (result: CredentialEditorResult) => Promise<void>,
 *   onValidate?: (result: CredentialEditorResult) => Promise<CredentialValidation|null>,
 *   onClose: () => void
 * } } props
 *
 * With `onValidate`, the input is validated once it is complete and stays
 * unchanged for a second, and the verdict is shown in a notice under the title. A
 * credential being created is validated only once the user changed it; one
 * being edited is validated as loaded, too. Validation never blocks saving.
 */
export default function CredentialEditor(props) {
  const {
    mode,
    configurationTemplate,
    existingCredentials = [],
    initialValues = EMPTY,
    loading = false,
    secretReferences = null,
    displayName: initialDisplayName = '',
    credentialName: initialCredentialName = '',
    onSubmit,
    onValidate,
    onClose
  } = props;

  const idPrefix = useId();

  const isCreate = mode === 'create';

  const [ idSuffix ] = useState(generateCredentialIdSuffix);

  const [ identity ] = useState(() => isCreate
    ? getUniqueCredentialIdentity(initialDisplayName, existingCredentials, idSuffix)
    : { displayName: initialDisplayName, credentialId: initialCredentialName || '' }
  );

  const [ displayName, setDisplayName ] = useState(identity.displayName);
  const [ credentialName, setCredentialName ] = useState(identity.credentialId);
  const [ values, setValues ] = useState(initialValues);
  const [ submitting, setSubmitting ] = useState(false);
  const [ error, setError ] = useState(null);

  const edited = useRef(false);
  const errorRef = useRef(null);

  // values load asynchronously when editing; don't overwrite what the user typed meanwhile
  useEffect(() => {
    if (!edited.current) {
      setValues(initialValues);
    }
  }, [ initialValues ]);

  // the error may sit below the fold of a long form
  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [ error ]);

  // secret existence is checked once typing pauses, to not flash warnings mid-word
  const checkedValues = useDebouncedValue(values);

  const properties = configurationTemplate?.properties || [];
  const visibleFields = getVisibleProperties(properties, values);

  const fieldGroups = getFieldGroups(
    visibleFields.filter(field => field.type !== 'Hidden'),
    configurationTemplate?.groups
  );

  const otherCredentials = isCreate
    ? existingCredentials
    : existingCredentials.filter(credential => credential.name !== initialCredentialName);

  const trimmedDisplayName = displayName.trim();

  const duplicateDisplayName = trimmedDisplayName && otherCredentials.some(
    credential => credential.metadata?.displayName?.trim() === trimmedDisplayName
  );

  const displayNameError = duplicateDisplayName
    ? 'A credential with this name already exists. Choose a different name.'
    : null;

  const duplicateCredentialName = otherCredentials.some(credential => credential.name === credentialName);

  const fieldsValid = visibleFields.every(field => !getFieldError(field, values[ getFieldKey(field) ]));

  const canSubmit = !loading
    && !submitting
    && !getCredentialIdError(credentialName)
    && !displayNameError
    && !duplicateCredentialName
    && fieldsValid;

  // the values as loaded or defaulted, not yet changed by the user
  const pristine = values === initialValues;

  // plain text must not be sent for checking, a credential should reference its secrets
  const hasPlainTextSecret = visibleFields.some(
    field => isPlainTextSecretValue(field, values[ getFieldKey(field) ])
  );

  // a reference to a secret that does not exist cannot resolve, so checking it says nothing;
  // neither does a reference without a name
  const referencesUnusableSecret = visibleFields.some(field => {
    const value = values[ getFieldKey(field) ] ?? '';

    return isIncompleteSecretReference(field, value)
      || (isSecretField(field) && getMissingSecretReference(value, secretReferences));
  });

  const validationKey = onValidate
    && !loading
    && !(isCreate && pristine)
    && fieldsValid
    && !hasPlainTextSecret
    && !referencesUnusableSecret
    ? JSON.stringify(buildCredentialValue(configurationTemplate, values))
    : null;

  const verdict = useValidation(
    onValidate,
    validationKey,
    { displayName: trimmedDisplayName, name: credentialName, values },
    pristine ? 0 : VALIDATION_DELAY
  );

  const validation = verdict || (onValidate && validationKey === null && !loading
    ? getUnvalidatedState({
      inputComplete: fieldsValid && !(isCreate && pristine),
      hasPlainTextSecret,
      referencesUnusableSecret
    })
    : null);

  const validationMessage = validation && (validation.message || VALIDATION_MESSAGES[ validation.status ]);

  const handleDisplayNameChange = event => {
    const value = event.target.value;

    setDisplayName(value);

    if (isCreate) {
      setCredentialName(toRandomCredentialId(value, idSuffix));
    }
  };

  const handleFieldChange = (key, value) => {
    edited.current = true;

    setValues(current => ({ ...current, [ key ]: value }));
  };

  const handleSubmit = async event => {
    event.preventDefault();

    if (!canSubmit) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        displayName: trimmedDisplayName,
        name: credentialName,
        values
      });

      // on success, the owner closes the editor
    } catch (error) {
      setSubmitting(false);
      setError(error.message || 'Something went wrong.');
    }
  };

  const handleOpenChange = open => {
    if (!open && !submitting) {
      onClose();
    }
  };

  const renderDropdown = (field, id, value, fieldError, describedBy) => {
    const key = getFieldKey(field);

    const choices = [
      ...(field.optional ? [ { name: EMPTY_CHOICE_LABEL, value: '' } ] : []),
      ...(field.choices || [])
    ];

    // select values must be non-empty strings, so use the choice index
    const selectedIndex = choices.findIndex(choice => choice.value === value);

    return (
      <Select
        value={ selectedIndex === -1 ? '' : String(selectedIndex) }
        onValueChange={ index => handleFieldChange(key, choices[ index ].value) }
      >
        <SelectTrigger
          id={ id }
          aria-invalid={ fieldError ? 'true' : undefined }
          aria-describedby={ describedBy }
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {
            choices.map((choice, index) => (
              <SelectItem key={ index } value={ String(index) }>{ choice.name }</SelectItem>
            ))
          }
        </SelectContent>
      </Select>
    );
  };

  const renderField = field => {
    const key = getFieldKey(field);
    const id = `${ idPrefix }-field-${ key }`;
    const errorId = `${ id }-error`;
    const warningId = `${ id }-warning`;
    const value = values[ key ] ?? '';

    const fieldError = getFieldError(field, value);

    const secretField = isSecretField(field);

    const missingSecret = secretField
      ? getMissingSecretReference(checkedValues[ key ] ?? '', secretReferences)
      : null;

    // Non-blocking hints, distinct from errors: plain text, a bare prefix, or a
    // reference to a secret that does not exist yet are all still saved, as there
    // is nothing to redirect the user to. Plain text takes precedence, since the
    // value contains no reference at all.
    const plainText = isPlainTextSecretValue(field, value);
    const incomplete = !plainText && isIncompleteSecretReference(field, value);

    const fieldWarning = !fieldError && (plainText
      ? (
        <>
          Storing this as plaintext exposes sensitive information on the connected
          { ' Camunda instance. Reference a secret instead, e.g. ' }
          <InlineCode>{ SECRET_REFERENCE_PREFIX }NAME</InlineCode>. <SecretDocsLink />.
        </>
      )
      : incomplete
        ? (
          <>
            Incomplete secret reference: <InlineCode>{ SECRET_REFERENCE_PREFIX }</InlineCode> is missing the secret name. <SecretDocsLink />.
          </>
        )
        : missingSecret
          ? (
            <>
              Secret <InlineCode>{ missingSecret }</InlineCode> does not exist on the connected Camunda instance. <SecretDocsLink />.
            </>
          )
          : null);

    const describedBy = fieldError ? errorId : (fieldWarning ? warningId : undefined);

    return (
      <div
        className="bio-credential-editor-field"
        key={ key }
        data-invalid={ fieldError ? '' : undefined }
        data-warning={ !fieldError && fieldWarning ? '' : undefined }
      >
        <Label htmlFor={ id } required={ isFieldRequired(field) }>
          { field.label || key }
        </Label>
        {
          field.type === 'Dropdown'
            ? renderDropdown(field, id, value, fieldError, describedBy)
            : secretField
              ? (
                <ComboBox
                  id={ id }
                  options={ secretReferences || [] }
                  value={ value }
                  placeholder={ SECRET_REFERENCE_PLACEHOLDER }
                  aria-invalid={ fieldError ? 'true' : undefined }
                  aria-describedby={ describedBy }
                  onChange={ value => handleFieldChange(key, value) }
                />
              )
              : (
                <Input
                  id={ id }
                  type="text"
                  value={ value }
                  placeholder={ field.secret ? SECRET_REFERENCE_PLACEHOLDER : undefined }
                  aria-invalid={ fieldError ? 'true' : undefined }
                  aria-describedby={ describedBy }
                  onChange={ event => handleFieldChange(key, event.target.value) }
                />
              )
        }
        { fieldError && (
          <Text as="p" variant="helper" className="bio-credential-editor-error" id={ errorId }>
            { fieldError }
          </Text>
        ) }
        {

          /*
           * Mounted for every secret field, not only once a warning exists: several screen
           * readers only announce a change to a live region already in the accessible tree,
           * not one inserted together with its content.
           */

          secretField && (
            <Text as="p" variant="helper" className="bio-credential-editor-warning" id={ warningId } role="status">
              { fieldWarning }
            </Text>
          )
        }
        { field.description && !fieldError && (
          <Text as="p" variant="helper" className="bio-credential-editor-description">
            { renderDescription(field.description) }
          </Text>
        ) }
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={ handleOpenChange }>
      <DialogContent
        size="md"
        className="bio-credential-editor"
        dismissOnOutsideClick={ false }
        { ...(configurationTemplate?.name ? {} : { 'aria-describedby': undefined }) }
      >
        <form onSubmit={ handleSubmit }>
          <DialogHeader>
            <DialogTitle>{ TITLES[ mode ] || TITLES.create }</DialogTitle>
            { configurationTemplate?.name && (
              <DialogDescription>{ configurationTemplate.name }</DialogDescription>
            ) }
          </DialogHeader>

          {

            /*
             * Between the title and the scrolling body, so it stays visible. Mounted while
             * validation is on, not only once a state exists, to be announced as a live
             * region (see secret field warnings); `display: contents` keeps it from
             * taking space while empty.
             */

            onValidate && (
              <div
                className="bio-credential-editor-validation"
                data-status={ validation?.status }
                role="status"
              >
                { validation && (
                  <div className="bio-credential-editor-notice">
                    <span className="bio-credential-editor-notice-icon">
                      { validation.status === 'checking'
                        ? <SpinnerIcon />
                        : <StatusIcon variant={ VALIDATION_ICON_VARIANTS[ validation.status ] } /> }
                    </span>
                    <span>{ validationMessage }</span>
                  </div>
                ) }
              </div>
            )
          }

          <DialogBody>
            { loading ? (
              <div className="bio-credential-editor-loading" role="status" aria-label="Loading credential">
                <Spinner />
              </div>
            ) : (
              <>
                <div className="bio-credential-editor-field" data-invalid={ displayNameError ? '' : undefined }>
                  <Label htmlFor={ `${ idPrefix }-display-name` }>Credential name</Label>
                  <Input
                    id={ `${ idPrefix }-display-name` }
                    type="text"
                    value={ displayName }
                    aria-invalid={ displayNameError ? 'true' : undefined }
                    aria-describedby={ (displayNameError || credentialName) ? `${ idPrefix }-display-name-help` : undefined }
                    onChange={ handleDisplayNameChange }
                  />
                  { displayNameError && (
                    <Text
                      as="p"
                      variant="helper"
                      className="bio-credential-editor-error"
                      id={ `${ idPrefix }-display-name-help` }
                    >
                      { displayNameError }
                    </Text>
                  ) }
                  { credentialName && !displayNameError && (
                    <Text
                      as="p"
                      variant="helper"
                      className="bio-credential-editor-description"
                      id={ `${ idPrefix }-display-name-help` }
                    >
                      Referenced as <InlineCode>{ CREDENTIAL_REFERENCE_PREFIX }{ credentialName }</InlineCode>
                    </Text>
                  ) }
                </div>

                { fieldGroups.map(group => (
                  <section className="bio-credential-editor-group" key={ group.id }>
                    <Heading as="h3" variant="heading-xs">{ group.label }</Heading>
                    { group.properties.map(renderField) }
                  </section>
                )) }

                { error && (
                  <div ref={ errorRef }>
                    <Alert variant="destructive" description={ error } />
                  </div>
                ) }
              </>
            ) }
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={ onClose } disabled={ submitting }>
              Cancel
            </Button>
            <Button type="submit" disabled={ !canSubmit } loading={ submitting }>
              { SUBMIT_LABELS[ mode ] || SUBMIT_LABELS.edit }
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
