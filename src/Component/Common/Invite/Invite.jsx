import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  FaSearch,
  FaUserPlus,
  FaCheck,
  FaTimes,
  FaPaperPlane,
  FaInfoCircle,
  FaUser,
  FaUserSecret,
} from 'react-icons/fa';
import Members from './Members';
import {
  getSentRequests,
  sendInvitation,
  reviewReceivedRequest,
  selectSentForGroup,
} from '../../../redux/requestSlice';
import { searchUser, removeUser, addDummyUser, removeDummyUser } from '../../../redux/groupSlice';
import Modal from '../Modal/Modal';
import Button from '../Primitives/Button';
import Input from '../Primitives/Input';
import Avatar from '../Primitives/Avatar';
import Tabs from '../Primitives/Tabs';
import { tabId, tabPanelId } from '../Primitives/tabIds';

// Manage members (#11, Tailwind). The logic is unchanged from #8: the live group
// comes from Redux, failed invitations stay queued, and the slices handle errors
// (e.g. 409 when removing someone whose balance isn't settled).

const fullName = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.email || 'User';

const Invite = ({ openInvite, handleClose, groupId }) => {
  //#region Component states
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);
  // Always the live group from Redux, so removed members and new guests show
  // at once (the modal used to hold a snapshot taken when it opened).
  const group = useSelector((state) => (state.group.groups || []).find((g) => String(g._id) === String(groupId)));
  const pendingInvitation = useSelector((state) => selectSentForGroup(state, groupId));
  const owner = group ? String(group.createdBy?._id || group.createdBy) : null;
  const dummyMembers = group?.dummyMembers || [];

  // Search and invite queue states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [usersToInvite, setUsersToInvite] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Dummy user states
  const [dummyName, setDummyName] = useState('');

  // UI Modes and Tabs
  const [memberTab, setMemberTab] = useState('members'); // "members" | "pending" | "dummy"
  const [mode, setMode] = useState('invite'); // "invite" | "dummy" (guest)
  const [loading, setLoading] = useState(false);
  //#endregion

  //#region Component hooks
  // On open (or another group): reload the pending list (the cached one stays
  // on screen meanwhile) and clear the form. Group data refreshing while the
  // modal is open doesn't clear what the user is typing.
  useEffect(() => {
    if (!openInvite || !groupId) return;
    dispatch(getSentRequests(groupId));
    setUsersToInvite([]);
    setSearchResults([]);
    setSearchQuery('');
    setHasSearched(false);
  }, [dispatch, groupId, openInvite]);

  // The group was deleted (or the user left it): nothing left to manage.
  const groupGone = Boolean(openInvite && groupId && !group);
  useEffect(() => {
    if (groupGone) handleClose();
  }, [groupGone, handleClose]);
  //#endregion

  //#region User Search & Invite API Methods
  const handleUserSearch = async () => {
    if (!searchQuery.trim()) {
      toast.info('Please enter a name or email to search');
      return;
    }
    try {
      setIsSearching(true);
      setHasSearched(true);
      const res = await dispatch(searchUser(searchQuery.trim())).unwrap();
      const users = res?.users || (res?.user ? [res.user] : []);
      setSearchResults(users);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleKeyDownSearch = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleUserSearch();
    }
  };

  const handleAddUserToQueue = (userToAdd) => {
    if (!userToAdd || !userToAdd._id) return;
    if (usersToInvite.some((u) => u._id === userToAdd._id)) {
      toast.info('User already in invitation queue');
      return;
    }
    setUsersToInvite((prev) => [...prev, userToAdd]);
  };

  const handleRemoveUserFromQueue = (userId) => {
    setUsersToInvite((prev) => prev.filter((u) => u._id !== userId));
  };

  // Every invitation is tried; one summary message. Users whose invitation
  // failed stay in the queue so they can be retried.
  const handleSendAllInvitations = async () => {
    if (usersToInvite.length === 0 || loading) return;
    const batch = usersToInvite;
    setLoading(true);
    try {
      const results = await Promise.allSettled(
        batch.map((user) => dispatch(sendInvitation({ groupId, invitedTo: user._id, silent: true })).unwrap()),
      );
      const failed = batch
        .map((user, i) => ({ user, result: results[i] }))
        .filter(({ result }) => result.status === 'rejected');
      const sentCount = batch.length - failed.length;

      if (sentCount > 0) dispatch(getSentRequests(groupId));

      if (failed.length === 0) {
        toast.success(sentCount === 1 ? 'Invitation sent' : `${sentCount} invitations sent`);
        setSearchResults([]);
        setSearchQuery('');
        setHasSearched(false);
        setMemberTab('pending');
      } else {
        const reasons = failed
          .map(({ user, result }) => `${user.firstName || user.email || 'User'}: ${result.reason || 'failed'}`)
          .join('; ');
        const prefix = sentCount > 0 ? `${sentCount} sent, ${failed.length} failed` : `${failed.length} failed`;
        toast.error(`${prefix}. ${reasons}`);
        if (sentCount > 0) setMemberTab('pending');
      }
      setUsersToInvite(failed.map(({ user }) => user));
    } finally {
      setLoading(false);
    }
  };

  const handleAddDummy = async () => {
    const name = dummyName.trim();
    if (!name || loading) return;
    try {
      setLoading(true);
      await dispatch(addDummyUser({ groupId, name })).unwrap();
      setDummyName('');
      setMemberTab('dummy');
    } catch {
      // toast error handled in slice
    } finally {
      setLoading(false);
    }
  };
  //#endregion

  const isGroupOwner = Boolean(currentUser?._id && owner && String(currentUser._id) === owner);

  // The slice updates the group in place and the balance listener refreshes
  // balances, so no full group reload is needed.
  const handleRemoveMember = async (userId) => {
    if (!isGroupOwner) return;
    try {
      setLoading(true);
      await dispatch(removeUser({ groupId, userId })).unwrap();
    } catch {
      // toast error handled in slice
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveDummy = async (dummyId) => {
    if (!isGroupOwner) return;
    try {
      setLoading(true);
      await dispatch(removeDummyUser({ groupId, dummyId })).unwrap();
    } catch {
      // toast error handled in slice
    } finally {
      setLoading(false);
    }
  };

  const handleCancelInvitation = async (invitationId) => {
    if (!invitationId || !isGroupOwner) return;
    try {
      setLoading(true);
      await dispatch(reviewReceivedRequest({ status: 'cancelled', requestId: invitationId, groupId })).unwrap();
    } catch {
      // toast error handled in thunk
    } finally {
      setLoading(false);
    }
  };

  if (!group) return null;

  const tabs = [
    { value: 'members', label: 'Members', count: group?.members?.length || 0 },
    { value: 'pending', label: 'Requests', count: pendingInvitation.length },
    { value: 'dummy', label: 'Guests', count: dummyMembers.length },
  ];
  const listKind = memberTab === 'members' ? 'member' : memberTab === 'pending' ? 'pending' : 'guest';
  const list =
    memberTab === 'members' ? group?.members || [] : memberTab === 'pending' ? pendingInvitation : dummyMembers;
  const emptyText = {
    members: 'No members yet.',
    pending: 'No pending invitations.',
    dummy: 'No guests yet. Add someone without an account to split with them.',
  }[memberTab];

  const modeBtn = (value, Icon, label) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={`flex-1 h-10 rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
        mode === value
          ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
          : 'bg-[var(--surface-1)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </button>
  );

  return (
    <Modal
      open={Boolean(openInvite)}
      onClose={handleClose}
      title="Manage members"
      description={group?.groupName}
      size="full"
    >
      <div className="space-y-4" aria-busy={loading}>
        {!isGroupOwner ? (
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[var(--brand-light)] border border-[var(--brand)]/30">
            <FaInfoCircle className="w-4 h-4 mt-0.5 text-[var(--brand)] shrink-0" />
            <div>
              <div className="text-sm font-bold text-[var(--text-primary)]">Only the owner can manage members</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Ask the group owner to invite people or add guests.
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              {modeBtn('invite', FaUser, 'Invite a person')}
              {modeBtn('dummy', FaUserSecret, 'Add a guest')}
            </div>

            {mode === 'invite' && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      aria-label="Search by name or email"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (hasSearched) setHasSearched(false);
                      }}
                      onKeyDown={handleKeyDownSearch}
                      leftIcon={FaSearch}
                      placeholder="Search by name or email"
                    />
                  </div>
                  <Button
                    onClick={handleUserSearch}
                    isLoading={isSearching}
                    disabled={isSearching || !searchQuery.trim()}
                  >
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
                      searchResults.map((found) => {
                        const isMember = group?.members?.some((m) => m._id === found._id);
                        const isInvited = pendingInvitation.some((p) => p._id === found._id);
                        const isQueued = usersToInvite.some((u) => u._id === found._id);
                        return (
                          <div
                            key={found._id}
                            className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-[var(--surface-2)]"
                          >
                            <Avatar src={found.profile} name={fullName(found)} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                {fullName(found)}
                              </div>
                              <div className="text-xs text-[var(--text-secondary)] truncate">{found.email}</div>
                            </div>
                            {isMember ? (
                              <span className="text-xs font-semibold text-[var(--text-secondary)] px-2">Member</span>
                            ) : isInvited ? (
                              <span className="text-xs font-semibold text-[var(--warning)] px-2">Invited</span>
                            ) : (
                              <Button
                                size="sm"
                                variant={isQueued ? 'secondary' : 'primary'}
                                icon={isQueued ? FaCheck : FaUserPlus}
                                disabled={isQueued}
                                onClick={() => handleAddUserToQueue(found)}
                              >
                                {isQueued ? 'Added' : 'Add'}
                              </Button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {usersToInvite.length > 0 && (
                  <div className="p-3 rounded-xl bg-[var(--brand-light)] border border-[var(--brand)]/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        To invite ({usersToInvite.length})
                      </span>
                      <Button size="sm" icon={FaPaperPlane} onClick={handleSendAllInvitations} isLoading={loading}>
                        Send invites
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {usersToInvite.map((u) => (
                        <span
                          key={u._id}
                          className="inline-flex items-center gap-1.5 h-8 pl-1 pr-1 rounded-full bg-[var(--surface-1)] border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)]"
                        >
                          <Avatar src={u.profile} name={fullName(u)} size="xs" />
                          {fullName(u)}
                          <button
                            type="button"
                            onClick={() => handleRemoveUserFromQueue(u._id)}
                            aria-label={`Don't invite ${fullName(u)}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--negative)]"
                          >
                            <FaTimes className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode === 'dummy' && (
              <form
                className="flex gap-2 items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddDummy();
                }}
              >
                <div className="flex-1">
                  <Input
                    label="Guest name"
                    helperText="For someone without a Hisabify account"
                    value={dummyName}
                    onChange={(e) => setDummyName(e.target.value)}
                    maxLength={60}
                    placeholder="e.g. Driver, Ravi"
                  />
                </div>
                <Button type="submit" disabled={!dummyName.trim() || loading} className="mb-6">
                  Add guest
                </Button>
              </form>
            )}
          </>
        )}

        <div className="space-y-2">
          <Tabs idBase="invite" items={tabs} value={memberTab} onChange={setMemberTab} ariaLabel="Member lists" />
          <div
            role="tabpanel"
            id={tabPanelId('invite', memberTab)}
            aria-labelledby={tabId('invite', memberTab)}
            className="max-h-72 overflow-y-auto"
          >
            {list.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] text-center py-6">{emptyText}</p>
            ) : (
              <ul className="space-y-2">
                {list.map((item, index) => (
                  <Members
                    key={item._id || item.invitationId || index}
                    user={item}
                    kind={listKind}
                    owner={owner}
                    currentUserId={currentUser?._id}
                    canManage={isGroupOwner && !loading}
                    onRemove={() =>
                      listKind === 'member'
                        ? handleRemoveMember(item._id)
                        : listKind === 'pending'
                          ? handleCancelInvitation(item.invitationId || item._id)
                          : handleRemoveDummy(item._id)
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default Invite;
