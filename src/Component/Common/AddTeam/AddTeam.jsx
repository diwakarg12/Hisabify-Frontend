import React, { useState, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
import { FaSearch, FaUserPlus, FaCheck, FaTimes, FaLock, FaPlus } from 'react-icons/fa';
import { createGroup, searchUser, updateGroup, resetSearchUsers } from '../../../redux/groupSlice';
import { sendInvitation } from '../../../redux/requestSlice';
import Modal from '../Modal/Modal';
import Button from '../Primitives/Button';
import Input from '../Primitives/Input';
import Avatar from '../Primitives/Avatar';
import {
  GROUP_CATEGORY_SUGGESTIONS,
  DEFAULT_GROUP_CATEGORIES,
  categoryInfo,
  sameCategory,
} from '../../../helpers/categories';

// Create / edit a group (#11, Tailwind). Same thunks and rules as before:
// - name and description are required; group names are unique per creator (409 from the server, #8)
// - categories already on a group can't be removed (they protect old expenses)
// - at least one category
// - invitations are sent after the group exists; the modal closes even if some fail (#8)

const fullName = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(' ');

const AddTeam = ({ onClose, user, editableData = null }) => {
  const dispatch = useDispatch();
  const isEdit = Boolean(editableData);

  const [teamDetails, setTeamDetails] = useState({ groupName: '', description: '' });
  const [selectedCategories, setSelectedCategories] = useState(DEFAULT_GROUP_CATEGORIES);
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [invitedMembers, setInvitedMembers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const initialCategoriesRef = useRef([]);
  const submittingRef = useRef(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (editableData) {
      setTeamDetails({
        groupName: editableData.groupName || '',
        description: editableData.description || '',
      });
      const existing = editableData?.categories || [];
      initialCategoriesRef.current = existing;
      if (existing.length > 0) setSelectedCategories([...existing]);
      if (editableData?.members) setInvitedMembers([...editableData.members]);
    } else {
      initialCategoriesRef.current = [];
    }
  }, [editableData]);

  //#region Categories
  const isExisting = (cat) => isEdit && initialCategoriesRef.current.some((c) => c.toLowerCase() === cat.toLowerCase());

  const lockedToast = (cat) =>
    toast.info(`"${cat}" is already used by this group and can't be removed, so old expenses keep their category.`);

  const removeCategory = (cat) => {
    if (isExisting(cat)) return lockedToast(cat);
    if (selectedCategories.length === 1) {
      toast.info('A group needs at least one category');
      return;
    }
    setSelectedCategories((prev) => prev.filter((c) => c !== cat));
  };

  // A suggestion is "on" when the group already has the same category under any
  // name (an old group may store "Rent & Bills" for Rent).
  const matchFor = (suggestion) => selectedCategories.find((c) => sameCategory(c, suggestion));

  const toggleSuggestion = (name) => {
    const match = matchFor(name);
    if (match) removeCategory(match);
    else setSelectedCategories((prev) => [...prev, name]);
  };

  const addCustomCategory = () => {
    const typed = customCategoryInput.trim();
    if (!typed) return;
    const already = selectedCategories.find((c) => c.toLowerCase() === typed.toLowerCase() || sameCategory(c, typed));
    if (already) {
      toast.info(`"${already}" is already in the list`);
      setCustomCategoryInput('');
      return;
    }
    // Typing a built-in name ("food") adds the built-in label ("Food & Dining").
    const info = categoryInfo(typed);
    const suggestion = !info.custom && GROUP_CATEGORY_SUGGESTIONS.find((s) => sameCategory(s.name, typed));
    setSelectedCategories((prev) => [...prev, suggestion ? suggestion.name : typed]);
    setCustomCategoryInput('');
  };

  const extraCategories = selectedCategories.filter(
    (c) => !GROUP_CATEGORY_SUGGESTIONS.some((s) => sameCategory(s.name, c)),
  );
  //#endregion

  //#region Member search (new groups only)
  const handleUserSearch = async () => {
    if (!searchQuery.trim()) {
      toast.info('Enter a name or email to search');
      return;
    }
    try {
      setIsSearching(true);
      setHasSearched(true);
      const res = await dispatch(searchUser(searchQuery.trim())).unwrap();
      setSearchResults(res?.users || (res?.user ? [res.user] : []));
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddUser = (u) => {
    if (!u?._id) return;
    if (invitedMembers.some((m) => m._id === u._id)) {
      toast.info('Already in the list');
      return;
    }
    setInvitedMembers((prev) => [...prev, u]);
  };

  const handleRemoveInvitedUser = (id) => setInvitedMembers((prev) => prev.filter((m) => m._id !== id));
  //#endregion

  //#region Submit
  const validate = () => {
    const e = {};
    if (!teamDetails.groupName.trim()) e.groupName = 'Enter a group name';
    if (!teamDetails.description.trim()) e.description = 'Enter a short description';
    setErrors(e);
    if (e.groupName) nameRef.current?.focus();
    return Object.keys(e).length === 0;
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    setTeamDetails((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  // Once the group exists the modal always closes, even if some invitations
  // fail: keeping the filled form open made users press Create again and get
  // a second group. The ref blocks a second call before the button disables.
  const handleCreateGroup = async () => {
    if (submittingRef.current) return;
    if (!validate()) return;
    submittingRef.current = true;
    setLoading(true);
    let created;
    try {
      created = await dispatch(
        createGroup({
          groupName: teamDetails.groupName.trim(),
          description: teamDetails.description.trim(),
          categories: selectedCategories,
        }),
      ).unwrap();
    } catch {
      // Nothing was created: keep the form so the user can fix it.
      submittingRef.current = false;
      setLoading(false);
      return;
    }

    const groupId = created?.group?._id;
    if (groupId && invitedMembers.length > 0) {
      const results = await Promise.allSettled(
        invitedMembers.map((m) => dispatch(sendInvitation({ groupId, invitedTo: m._id, silent: true })).unwrap()),
      );
      const failedNames = invitedMembers
        .filter((_, i) => results[i].status === 'rejected')
        .map((m) => m.firstName || m.email || 'a user');
      if (failedNames.length > 0) {
        toast.warn(
          `Group created, but ${
            failedNames.length === 1 ? '1 invitation' : `${failedNames.length} invitations`
          } couldn't be sent (${failedNames.join(', ')}). Invite them from Manage members.`,
        );
      }
    }

    dispatch(resetSearchUsers());
    setLoading(false);
    onClose();
  };

  const handleEditGroup = async () => {
    if (submittingRef.current) return;
    if (!validate()) return;
    submittingRef.current = true;
    try {
      setLoading(true);
      await dispatch(
        updateGroup({
          data: {
            groupName: teamDetails.groupName.trim(),
            description: teamDetails.description.trim(),
            categories: selectedCategories,
          },
          groupId: editableData?._id,
        }),
      ).unwrap();
      setLoading(false);
      onClose();
    } catch {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (isEdit) handleEditGroup();
    else handleCreateGroup();
  };
  //#endregion

  // While saving, closing would hide the result; ignore close requests.
  const requestClose = () => {
    if (!loading) onClose();
  };

  const chipBase =
    'inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]';

  return (
    <Modal
      open
      onClose={requestClose}
      title={isEdit ? 'Edit group' : 'Create a group'}
      description={isEdit ? 'Update the name, description and categories' : 'Set up the group and invite people'}
      size="full"
      closeOnBackdrop={false}
      initialFocusRef={nameRef}
      footer={
        <>
          <Button variant="secondary" onClick={requestClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="add-team-form" isLoading={loading} disabled={loading}>
            {isEdit ? 'Save changes' : 'Create group'}
          </Button>
        </>
      }
    >
      <form id="add-team-form" onSubmit={onSubmit} noValidate className="space-y-5">
        <Input
          ref={nameRef}
          label="Group name"
          name="groupName"
          value={teamDetails.groupName}
          onChange={onChange}
          placeholder="e.g. Goa Trip 2026 or Flatmates"
          maxLength={80}
          error={errors.groupName}
          required
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="add-team-description" className="text-sm font-semibold text-[var(--text-primary)]">
            Description <span className="text-[var(--negative)]">*</span>
          </label>
          <textarea
            id="add-team-description"
            name="description"
            rows={2}
            value={teamDetails.description}
            onChange={onChange}
            maxLength={300}
            placeholder="What is this group for?"
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? 'add-team-description-error' : undefined}
            className={`tactile-input w-full px-3 py-2.5 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] resize-y ${
              errors.description ? 'border-[var(--negative)]' : ''
            }`}
          />
          {errors.description && (
            <span id="add-team-description-error" className="text-xs font-medium text-[var(--negative)]">
              {errors.description}
            </span>
          )}
        </div>

        {/* Categories */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-[var(--text-primary)]">
            Expense categories <span className="text-[var(--negative)]">*</span>
          </legend>
          <p className="text-xs text-[var(--text-secondary)]">
            Tap to choose. Categories with a lock are already used by this group.
          </p>
          <div className="flex flex-wrap gap-2" data-testid="category-suggestions">
            {GROUP_CATEGORY_SUGGESTIONS.map((s) => {
              const match = matchFor(s.name);
              const shown = match || s.name;
              const locked = match && isExisting(match);
              return (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={Boolean(match)}
                  onClick={() => toggleSuggestion(s.name)}
                  className={`${chipBase} ${
                    match
                      ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                      : 'bg-[var(--surface-1)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {locked ? <FaLock className="w-2.5 h-2.5" /> : <span aria-hidden="true">{s.icon}</span>}
                  {shown}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 pt-1">
            <div className="flex-1">
              <Input
                aria-label="Your own category"
                value={customCategoryInput}
                onChange={(e) => setCustomCategoryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomCategory();
                  }
                }}
                maxLength={40}
                placeholder="Add your own (e.g. Snacks, Gym)"
              />
            </div>
            <Button
              variant="secondary"
              icon={FaPlus}
              onClick={addCustomCategory}
              disabled={!customCategoryInput.trim()}
            >
              Add
            </Button>
          </div>

          {extraCategories.length > 0 && (
            <div className="flex flex-wrap gap-2 p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              {extraCategories.map((c) => {
                const locked = isExisting(c);
                return (
                  <span
                    key={c}
                    className={`${chipBase} bg-[var(--surface-1)] border-[var(--border-strong)] text-[var(--text-primary)] pr-1`}
                  >
                    {locked ? (
                      <FaLock className="w-2.5 h-2.5 text-[var(--text-muted)]" />
                    ) : (
                      <span aria-hidden="true">🏷️</span>
                    )}
                    {c}
                    {locked ? (
                      <span className="pr-2" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeCategory(c)}
                        aria-label={`Remove ${c}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--negative)]"
                      >
                        <FaTimes className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </fieldset>

        {/* Members: new groups only (existing groups use Manage members) */}
        {!isEdit && (
          <section className="space-y-2" aria-labelledby="add-team-members">
            <div className="flex items-center justify-between">
              <h3 id="add-team-members" className="text-sm font-semibold text-[var(--text-primary)]">
                Invite people
              </h3>
              {invitedMembers.length > 0 && (
                <span className="text-xs font-semibold text-[var(--brand)]">{invitedMembers.length} selected</span>
              )}
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  aria-label="Search by name or email"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (hasSearched) setHasSearched(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleUserSearch();
                    }
                  }}
                  leftIcon={FaSearch}
                  placeholder="Search by name or email"
                />
              </div>
              <Button onClick={handleUserSearch} isLoading={isSearching} disabled={isSearching || !searchQuery.trim()}>
                Search
              </Button>
            </div>

            {hasSearched && !isSearching && (
              <div className="rounded-xl border border-[var(--border)] p-2 space-y-1">
                {searchResults.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)] text-center py-2">
                    No one found for &ldquo;{searchQuery}&rdquo;
                  </p>
                ) : (
                  searchResults.map((u) => {
                    const added = invitedMembers.some((m) => m._id === u._id);
                    return (
                      <div key={u._id} className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-[var(--surface-2)]">
                        <Avatar src={u.profile} name={fullName(u)} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{fullName(u)}</div>
                          <div className="text-xs text-[var(--text-secondary)] truncate">{u.email}</div>
                        </div>
                        <Button
                          size="sm"
                          variant={added ? 'secondary' : 'primary'}
                          icon={added ? FaCheck : FaUserPlus}
                          disabled={added}
                          onClick={() => handleAddUser(u)}
                        >
                          {added ? 'Added' : 'Add'}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {invitedMembers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {invitedMembers.map((m) => (
                  <span
                    key={m._id}
                    className="inline-flex items-center gap-1.5 h-8 pl-1 pr-1 rounded-full bg-[var(--brand-light)] border border-[var(--brand)]/30 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <Avatar src={m.profile} name={fullName(m)} size="xs" />
                    {fullName(m)}
                    <button
                      type="button"
                      onClick={() => handleRemoveInvitedUser(m._id)}
                      aria-label={`Don't invite ${fullName(m)}`}
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--negative)]"
                    >
                      <FaTimes className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {!isEdit && (
          <div className="flex items-center gap-2 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-secondary)] min-w-0">
            <Avatar src={user?.profile} name={fullName(user)} size="xs" />
            <span className="truncate">
              Created by <strong className="text-[var(--text-primary)]">{fullName(user)}</strong>
            </span>
          </div>
        )}
      </form>
    </Modal>
  );
};

export default AddTeam;
