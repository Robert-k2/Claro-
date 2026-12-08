import React, { useEffect, useState } from 'react'; // Import React plus the useEffect and useState hooks
import { // Start importing UI building blocks from React Native
  View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl, TextInput, // Container, text, scroller, tappable, spinner, pull-to-refresh, text field
} from 'react-native'; // End of the react-native import
import { StatusBar } from 'expo-status-bar'; // Component that controls the phone's status bar style
import { Ionicons } from '@expo/vector-icons'; // Icon set used for all icons in the app
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'; // Provider + hook to avoid notches/home bars
import * as DocumentPicker from 'expo-document-picker'; // Lets the user pick a file from their device
import { PEOPLE, TODAY } from './src/data'; // Static people info and today's date string
import { // Start importing API helpers
  api, MODE, BASE_URL, checkServer, logout, setUnauthorizedHandler, // API client, mode label, server URL, health check, logout, 401 handler setter
} from './src/api'; // End of the api import
import { C, shadow } from './src/ui'; // Color palette and shadow style shared across the UI
import { // Start importing the per-tab screens
  CaseScreen, BookScreen, MineScreen, SlotsScreen, ReviewScreen, CasesScreen, // Client, consultant and admin screens
} from './src/screens'; // End of the screens import

// Tabs available for each role
const TABS = { // Map of role -> list of [key, label, icon] tabs
  client: [['case', 'My case', 'document-text'], ['book', 'Book', 'calendar'], ['mine', 'Bookings', 'bookmark']], // Tabs a client sees
  consultant: [['slots', 'My slots', 'time'], ['review', 'Documents', 'checkmark-done']], // Tabs a consultant sees
  admin: [['cases', 'All cases', 'people']], // Tabs an admin sees
}; // End of TABS
const SUBTITLE = { client: 'Your Czech study visa', consultant: 'Visa consultant', admin: 'Administrator' }; // Header subtitle text per role

const inputStyle = { // Shared style object for text inputs
  height: 52, // Input is 52 px tall
  borderWidth: 1, // 1 px border
  borderColor: C.line, // Border uses the light line color
  borderRadius: 10, // Rounded corners
  backgroundColor: C.white, // White background
  paddingHorizontal: 16, // Space inside left and right edges
  fontSize: 16, // Text size
  color: C.ink, // Text color (dark ink)
}; // End of inputStyle
const labelStyle = { fontSize: 14, fontWeight: '700', color: C.ink, marginBottom: 6 }; // Shared style for field labels
const buttonStyle = { // Shared style for primary buttons
  height: 52, // Button height
  borderRadius: 10, // Rounded corners
  backgroundColor: C.brand, // Brand-colored background
  alignItems: 'center', // Center content horizontally
  justifyContent: 'center', // Center content vertically
}; // End of buttonStyle

// ---------- Server connection indicator (checks /api/health) ----------
function ServerStatus() { // Small component showing whether the API server is reachable
  const [st, setSt] = useState({ checking: true }); // Status state; starts in "checking" mode

  const check = async () => { // Function that pings the server
    setSt({ checking: true }); // Show "checking" while waiting
    const r = await checkServer(); // Call the health endpoint and wait for the result
    setSt({ checking: false, ...r }); // Store the result (e.g. ok: true/false) and stop checking
  }; // End of check

  useEffect(() => { check(); }, []); // Run the check once when the component first appears

  const color = st.checking ? C.mut : st.ok ? '#16A34A' : C.bad; // Gray while checking, green if ok, red if failed
  const text = st.checking // Choose the message text
    ? 'Checking server...' // Message while checking
    : st.ok // If the check finished and succeeded
      ? 'Server connected' // Success message
      : `Cannot reach ${BASE_URL}`; // Failure message including the address

  return ( // Render the indicator
    <Pressable // Tappable wrapper so the user can retry
      onPress={check} // Tapping re-runs the check
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 }} // Row layout: dot + text, spaced out
    >
      {/* Colored status dot */}
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      {/* Status message text, colored to match the dot */}
      <Text style={{ color, fontSize: 13, fontWeight: '600', flexShrink: 1 }}>
        {/* Show the message, plus a retry hint if the check failed */}
        {text}{!st.checking && !st.ok ? '  (tap to retry)' : ''}
      </Text>
    </Pressable>
  ); // End of return
} // End of ServerStatus

// ---------- Login ----------
function LoginScreen({ onLoggedIn }) { // Login screen; calls onLoggedIn(user) on success
  const insets = useSafeAreaInsets(); // Get safe-area padding (notch, etc.)
  const [staff, setStaff] = useState(false); // false = client login, true = staff (consultant/admin) login
  const [name, setName] = useState(''); // Value of the name field
  const [password, setPassword] = useState(''); // Value of the password field
  const [busy, setBusy] = useState(false); // True while the login request is running
  const [error, setError] = useState(''); // Error message to display

  const submit = async () => { // Handles pressing the login button
    if (!name.trim() || !password) { // If name (ignoring spaces) or password is empty
      setError('Enter your name and password'); // Tell the user what is missing
      return; // Stop here
    } // End of validation
    setBusy(true); // Show the spinner and disable the button
    setError(''); // Clear any previous error
    try { // Try to log in
      // The client screen only accepts clients. The staff screen accepts consultants and admins.
      const user = await api.login(name.trim(), password, staff ? null : 'client'); // Call API; restrict to role 'client' on the client screen
      if (staff && user.role === 'client') { // If a client tried to use the staff screen
        logout(); // Discard the session that was just created
        setError('Clients log in on the client screen'); // Explain the problem
        setBusy(false); // Re-enable the button
        return; // Stop here
      } // End of role check
      onLoggedIn(user); // Tell the parent login succeeded
    } catch (e) { // If the login request failed
      // For network errors the message already contains the address that failed
      setError(e.isNetwork ? `${e.message}. Check that the API is running.` : e.message); // Show a network hint or the server's message
      setBusy(false); // Re-enable the button
    } // End of try/catch
  }; // End of submit

  return ( // Render the login screen
    <View style={{ flex: 1, backgroundColor: C.white }}>
      {/* Dark status bar icons on the white background */}
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled" // Taps work even while the keyboard is open
        contentContainerStyle={{ flexGrow: 1, padding: 28, paddingTop: insets.top + 56 }} // Fill height, pad, and leave room for the notch
      >
        {/* Logo badge */}
        <View style={{
          width: 48, height: 48, borderRadius: 12, backgroundColor: C.brand, // Square brand-colored rounded box
          alignItems: 'center', justifyContent: 'center', // Center the icon inside
        }}>
          {/* Shield icon inside the logo badge */}
          <Ionicons name="shield-checkmark" size={26} color={C.white} />
        </View>
        {/* App title */}
        <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink, marginTop: 16 }}>
          Claro Visa Portal
        </Text>
        {/* Subtitle that changes depending on client/staff mode */}
        <Text style={{ fontSize: 16, color: C.sub, marginTop: 6, marginBottom: 20 }}>
          {staff // If in staff mode
            ? 'Log in to manage visa cases and documents.' // Staff text
            : 'Log in to follow your visa case and upload documents.'} {/* Client text */}
        </Text>

        {/* Server connection indicator */}
        <ServerStatus />

        {/* Label for the name field */}
        <Text style={labelStyle}>Name</Text>
        <TextInput
          value={name} // Show the current name
          onChangeText={setName} // Update state as the user types
          autoCapitalize="none" // Don't auto-capitalize
          autoCorrect={false} // Don't autocorrect usernames
          autoComplete="username" // Let the OS suggest saved usernames
          style={inputStyle} // Apply shared input style
        />

        {/* Label for the password field, with extra top spacing */}
        <Text style={[labelStyle, { marginTop: 20 }]}>Password</Text>
        <TextInput
          value={password} // Show the current password
          onChangeText={setPassword} // Update state as the user types
          secureTextEntry // Hide the characters
          autoCapitalize="none" // Don't auto-capitalize
          autoComplete="current-password" // Let the OS suggest saved passwords
          onSubmitEditing={submit} // Pressing "return" on the keyboard submits
          style={inputStyle} // Apply shared input style
        />

        {/* Show the error text only if there is an error */}
        {!!error && (
          <Text style={{ color: C.bad, marginTop: 14, fontWeight: '600' }}>{error}</Text>
        )}

        {/* Main login button */}
        <Pressable onPress={submit} disabled={busy} style={[buttonStyle, { marginTop: 24 }]}>
          {busy // While the request is running
            ? <ActivityIndicator color={C.white} /> // Show a spinner
            : ( // Otherwise show the button text
              <Text style={{ color: C.white, fontSize: 16, fontWeight: '800' }}>
                {staff ? 'Log in' : 'Log in as a client'}
              </Text>
            )}
        </Pressable>

        {/* Link that toggles between client and staff login */}
        <Pressable
          onPress={() => { setStaff(!staff); setError(''); }} // Flip the mode and clear any error
          style={{ alignSelf: 'center', paddingVertical: 16 }} // Centered with vertical padding
        >
          {/* Toggle link text */}
          <Text style={{ color: C.brand, fontWeight: '700' }}>
            {staff ? 'Are you a client? Log in here' : 'Are you a consultant? Log in here'}
          </Text>
        </Pressable>

        {/* Footer note pushed to the bottom with marginTop: 'auto' */}
        <Text style={{ color: C.sub, textAlign: 'center', marginTop: 'auto', paddingTop: 24 }}>
          Need an account? Your consultant will send you an invitation.
        </Text>
      </ScrollView>
    </View>
  ); // End of return
} // End of LoginScreen

// ---------- First login: choose a new password ----------
function ChangePasswordScreen({ onDone, onLogout }) { // Screen shown when the user still has a temporary password
  const insets = useSafeAreaInsets(); // Safe-area padding values
  const [oldPw, setOldPw] = useState(''); // Temporary (current) password input
  const [newPw, setNewPw] = useState(''); // New password input
  const [again, setAgain] = useState(''); // Repeat-new-password input
  const [busy, setBusy] = useState(false); // True while saving
  const [error, setError] = useState(''); // Error message to display

  const submit = async () => { // Handles pressing "Save password"
    if (newPw.length < 8) { setError('New password must be at least 8 characters'); return; } // Enforce minimum length
    if (newPw !== again) { setError('The new passwords do not match'); return; } // Make sure both entries match
    setBusy(true); // Show spinner and disable the button
    setError(''); // Clear previous error
    try { // Try to change the password
      await api.changePassword(oldPw, newPw); // Send old and new passwords to the API
      onDone(); // Tell the parent it worked
    } catch (e) { // If the API rejected it
      setError(e.message); // Show the server's message
      setBusy(false); // Re-enable the button
    } // End of try/catch
  }; // End of submit

  return ( // Render the screen
    <View style={{ flex: 1, backgroundColor: C.white }}>
      {/* Dark status bar icons */}
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled" // Taps work with the keyboard open
        contentContainerStyle={{ flexGrow: 1, padding: 28, paddingTop: insets.top + 56 }} // Padding and notch spacing
      >
        {/* Screen title */}
        <Text style={{ fontSize: 28, fontWeight: '800', color: C.ink }}>Choose a new password</Text>
        {/* Explanation text */}
        <Text style={{ fontSize: 16, color: C.sub, marginTop: 6, marginBottom: 28 }}>
          You are using a temporary password. Set your own to continue.
        </Text>

        {/* Label + input for the temporary password */}
        <Text style={labelStyle}>Temporary password</Text>
        <TextInput value={oldPw} onChangeText={setOldPw} secureTextEntry autoCapitalize="none" style={inputStyle} />

        {/* Label + input for the new password */}
        <Text style={[labelStyle, { marginTop: 20 }]}>New password</Text>
        <TextInput value={newPw} onChangeText={setNewPw} secureTextEntry autoCapitalize="none" style={inputStyle} />

        {/* Label + input to repeat the new password */}
        <Text style={[labelStyle, { marginTop: 20 }]}>Repeat new password</Text>
        <TextInput value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" style={inputStyle} />

        {/* Show the error only if there is one */}
        {!!error && (
          <Text style={{ color: C.bad, marginTop: 14, fontWeight: '600' }}>{error}</Text>
        )}

        {/* Save button */}
        <Pressable onPress={submit} disabled={busy} style={[buttonStyle, { marginTop: 24 }]}>
          {busy // While saving
            ? <ActivityIndicator color={C.white} /> // Show spinner
            : <Text style={{ color: C.white, fontSize: 16, fontWeight: '800' }}>Save password</Text>} {/* Otherwise show label */}
        </Pressable>
        {/* Log out link in case the user wants to leave */}
        <Pressable onPress={onLogout} style={{ alignSelf: 'center', paddingVertical: 16 }}>
          <Text style={{ color: C.brand, fontWeight: '700' }}>Log out</Text>
        </Pressable>
      </ScrollView>
    </View>
  ); // End of return
} // End of ChangePasswordScreen

// ---------- Main app ----------
function Shell() { // Main component: handles login state, data loading, header, tabs
  const insets = useSafeAreaInsets(); // Safe-area padding values
  const [user, setUser] = useState(null); // Logged-in user object (null = not logged in)
  const [who, setWho] = useState(null); // Key identifying the person (case key / consultant name)
  const [S, setS] = useState(null); // Full app state loaded from the server
  const [err, setErr] = useState(''); // Error message from loading data
  const [netErr, setNetErr] = useState(false); // True if the error was a network problem
  const [tab, setTab] = useState('case'); // Currently selected tab key
  const [toast, setToast] = useState(null); // Temporary popup message {m, bad}
  const [pulling, setPulling] = useState(false); // True while pull-to-refresh is active

  const say = (m, bad) => { setToast({ m, bad }); setTimeout(() => setToast(null), 4000); };

  const refresh = async () => { // Reload app state from the server
    try { // Try to fetch
      setS(await api.state()); // Save the fetched state
      setErr(''); // Clear any error
      setNetErr(false); // Clear the network-error flag
    } catch (e) { // If fetching failed
      setErr(e.message); // Save the error message
      setNetErr(!!e.isNetwork); // Remember whether it was a network error
    } // End of try/catch
  }; // End of refresh

  const signOut = () => { // Log the user out and reset local state
    logout(); // Clear the session in the API layer
    setUser(null); // Forget the user
    setWho(null); // Forget the person key
    setS(null); // Drop the loaded data
    setErr(''); // Clear errors
  }; // End of signOut

  const onLoggedIn = (u) => { // Called after a successful login
    // Clients and consultants have a key (case key / 'martin' / 'tereza').
    // Admins have none, so use the admin entry in PEOPLE for display.
    const key = u.key || Object.keys(PEOPLE).find((k) => PEOPLE[k].role === u.role); // Use user's key, or find the PEOPLE entry for their role
    setWho(key); // Save the key
    setTab(TABS[u.role][0][0]); // Select the first tab for this role
    setUser(u); // Save the user (this switches away from the login screen)
  }; // End of onLoggedIn

  // If the server says the session is missing or expired, go back to the login screen
  useEffect(() => { setUnauthorizedHandler(signOut); }, []); // Register signOut as the handler for unauthorized (401) responses

  // Load data only after a successful login and password change
  useEffect(() => { // Runs whenever `user` changes
    if (user && !user.mustChangePassword) refresh(); // Fetch data only for a logged-in user with a permanent password
  }, [user]); // Dependency: re-run when user changes

  const run = async (fn, ok) => { // Helper: run an action, show toast, then refresh data
    try { await fn(); if (ok) say(ok); } catch (e) { console.log('ACTION FAILED:', e); say(e.message, true); } // Run action; show success text or error toast
    await refresh(); // Reload data so the UI is up to date
    return true; // Signal completion
  }; // End of run

  const a = { // Object of actions passed down to the screens
    book: (id) => { console.log('BOOK PRESSED', { id, who }); return run(() => api.book(id, who), 'Consultation booked'); }, // Book a slot for the current person
    cancel: (id) => run(() => api.cancel(id, who), 'Booking cancelled'), // Cancel a booking
    upload: async (c, i) => { // Upload a document for case c, item i
      const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false }); // Open the file picker
      if (r.canceled || !r.assets?.length) return; // Do nothing if the user cancelled or picked nothing
      const file = r.assets[0].name; // Take the chosen file's name
      await run(() => api.upload(c, i, file), 'Uploaded ' + file); // Send it to the API and show a toast
    }, // End of upload
    review: (c, i, ok, note) => { // Approve or reject a document
      if (!ok && !note?.trim()) return say('Add a correction note first', true); // Rejecting requires a note
      return run(() => api.review(c, i, ok, note), ok ? 'Document approved' : 'Sent back for correction'); // Send the review and show the matching toast
    }, // End of review
    addSlot: async (c, date, time) => { // Create a consultation slot
      const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date); // Date must look like YYYY-MM-DD
      const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(time); // Time must be a valid HH:MM (24h)
      if (!dateOk || !timeOk) { say('Use YYYY-MM-DD and HH:MM', true); return false; } // Reject bad formats
      if (date < TODAY) { say('That date is in the past', true); return false; } // Reject past dates
      try { await api.addSlot(c, date, time); say('Slot created'); await refresh(); return true; } // Create slot, toast, reload, report success
      catch (e) { say(e.message, true); return false; } // On failure show error and report failure
    }, // End of addSlot
    delSlot: (id) => run(() => api.delSlot(id), 'Slot removed'), // Delete a slot
    setStatus: (c, s) => run(() => api.setStatus(c, s), 'Case set to ' + s), // Change a case's status
  }; // End of actions object

  // 1. Not logged in
  if (!user) return <LoginScreen onLoggedIn={onLoggedIn} />; // Show login if nobody is logged in

  // 2. Temporary password must be replaced first
  if (user.mustChangePassword) { // If the user still has a temporary password
    return ( // Show the change-password screen
      <ChangePasswordScreen
        onDone={() => setUser({ ...user, mustChangePassword: false })} // After success, mark the password as changed
        onLogout={signOut} // Allow logging out from this screen
      />
    ); // End of return
  } // End of password check

  // 3. Loading or error
  if (!S) { // If data hasn't loaded yet
    return ( // Show loading or error view
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        {err ? ( // If there is an error
          <>
            {/* Icon: cloud-offline for network errors, alert for others */}
            <Ionicons name={netErr ? 'cloud-offline' : 'alert-circle'} size={44} color={C.mut} />
            {/* Error heading */}
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800', marginTop: 10 }}>
              {netErr ? 'Cannot reach the server' : 'Something went wrong'}
            </Text>
            {/* Error details */}
            <Text style={{ color: C.sub, textAlign: 'center', marginVertical: 8 }}>
              {netErr // If it's a network error
                ? `Could not connect to ${BASE_URL}.\nCheck that the API is running and EXPO_PUBLIC_API_URL is correct.` // Show connection help
                : err} {/* Otherwise show the raw error message */}
            </Text>
            {/* Retry button */}
            <Pressable onPress={refresh}>
              <Text style={{ color: C.brand, fontWeight: '800', fontSize: 16 }}>Try again</Text>
            </Pressable>
            {/* Log out button */}
            <Pressable onPress={signOut} style={{ marginTop: 16 }}>
              <Text style={{ color: C.sub, fontWeight: '700' }}>Log out</Text>
            </Pressable>
          </>
        ) : <ActivityIndicator color={C.brand} size="large" />} {/* No error yet: show a big spinner */}
      </View>
    ); // End of return
  } // End of loading/error block

  const role = user.role; // The user's role: client, consultant or admin
  const person = PEOPLE[who] || { short: user.name }; // Person info for greeting; fall back to the user's name
  const screens = { // Map of tab key -> screen element
    case: <CaseScreen S={S} who={who} a={a} />, // Client's case overview
    book: <BookScreen S={S} a={a} />, // Booking a consultation
    mine: <MineScreen S={S} who={who} a={a} />, // Client's own bookings
    slots: <SlotsScreen S={S} who={who} a={a} />, // Consultant's slots
    review: <ReviewScreen S={S} a={a} />, // Consultant's document review
    cases: <CasesScreen S={S} a={a} />, // Admin's list of all cases
  }; // End of screens

  return ( // Render the main app layout
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Light status bar icons on the dark header */}
      <StatusBar style="light" />
      {/* Header block */}
      <View style={{
        backgroundColor: C.brandDark, paddingTop: insets.top + 10, paddingHorizontal: 18, // Dark background, notch spacing, side padding
        paddingBottom: 16, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, // Bottom padding and rounded bottom corners
      }}>
        {/* Top row: logo/title on the left, mode badge on the right */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Icon + app name */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="shield-checkmark" size={22} color="#5EEAD4" />
            <Text style={{ color: C.white, fontSize: 18, fontWeight: '800' }}>Claro Visa Portal</Text>
          </View>
          {/* Badge showing the current MODE (e.g. DEMO / LIVE) */}
          <View style={{ backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
            <Text style={{ color: '#CCFBF1', fontSize: 11, fontWeight: '800' }}>{MODE.toUpperCase()} MODE</Text>
          </View>
        </View>
        {/* Greeting with the person's short name */}
        <Text style={{ color: C.white, fontSize: 24, fontWeight: '800', marginTop: 16 }}>
          Hello, {person.short}
        </Text>
        {/* Row: role subtitle on the left, log out button on the right */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
          <Text style={{ color: '#99F6E4' }}>{SUBTITLE[role]}</Text>
          {/* Log out button */}
          <Pressable
            onPress={signOut} // Log out when tapped
            style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.12)' }} // Pill-shaped translucent button
          >
            <Text style={{ color: '#CCFBF1', fontWeight: '700', fontSize: 13 }}>Log out</Text>
          </Pressable>
        </View>
      </View>

      {/* Scrollable content area showing the active tab's screen */}
      <ScrollView
        style={{ flex: 1 }} // Take all remaining space
        contentContainerStyle={{ padding: 16, paddingBottom: 30 }} // Padding around the content
        keyboardShouldPersistTaps="handled" // Taps work with the keyboard open
        refreshControl={( // Add pull-to-refresh
          <RefreshControl
            refreshing={pulling} // Show spinner while refreshing
            onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} // Reload data then hide spinner
            tintColor={C.brand} // Spinner color (iOS)
          />
        )}
      >
        {/* Render the screen for the selected tab */}
        {screens[tab]}
      </ScrollView>

      {/* Toast popup, shown only when there is a message */}
      {!!toast && (
        <View style={{
          position: 'absolute', bottom: 96 + insets.bottom, alignSelf: 'center', flexDirection: 'row', // Float above the tab bar, centered
          gap: 8, alignItems: 'center', backgroundColor: toast.bad ? C.bad : C.ink, borderRadius: 99, // Red for errors, dark for success, pill shape
          paddingHorizontal: 16, paddingVertical: 11, ...shadow, // Padding and shared shadow
        }}>
          {/* Icon: alert for errors, checkmark for success */}
          <Ionicons name={toast.bad ? 'alert-circle' : 'checkmark-circle'} size={18} color={C.white} />
          {/* Toast message text */}
          <Text style={{ color: C.white, fontWeight: '600' }}>{toast.m}</Text>
        </View>
      )}

      {/* Bottom tab bar */}
      <View style={{
        flexDirection: 'row', backgroundColor: C.white, paddingBottom: insets.bottom, // Horizontal row, white, avoid home indicator
        paddingTop: 6, borderTopWidth: 1, borderColor: C.line, // Top padding and a thin top border
      }}>
        {/* Create one button per tab for this role */}
        {TABS[role].map(([k, label, icon]) => {
          const on = k === tab; // True if this tab is the selected one
          return ( // Render the tab button
            <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 6 }}>
              {/* Pill behind the icon, highlighted when active */}
              <View style={{ backgroundColor: on ? C.brandSoft : 'transparent', paddingHorizontal: 18, paddingVertical: 4, borderRadius: 99 }}>
                {/* Filled icon when active, outline version when not */}
                <Ionicons name={on ? icon : icon + '-outline'} size={22} color={on ? C.brand : C.mut} />
              </View>
              {/* Tab label, colored by active state */}
              <Text style={{ fontSize: 12, fontWeight: '700', color: on ? C.brand : C.mut, marginTop: 2 }}>{label}</Text>
            </Pressable>
          ); // End of tab button
        })}
      </View>
    </View>
  ); // End of return
} // End of Shell

export default function App() { // Root component exported to Expo
  return <SafeAreaProvider><Shell /></SafeAreaProvider>; // Wrap the app in the safe-area provider so insets work
} // End of App