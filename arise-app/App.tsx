import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, StatKey, StudySubject, WorkoutEntry, WorkoutSet } from './src/types';
import { applyXp, getRank, getTodayKey, xpForNextLevel } from './src/xpEngine';

const STORAGE_KEY = 'ARISE_SYSTEM_STATE_V1';

const DEFAULT_STATE: AppState = {
  hunterName: 'Hunter',
  level: 1,
  xp: 0,
  stats: { STR: 10, AGI: 10, VIT: 10, INT: 10, WIL: 10 },
  lastDate: getTodayKey(),

  waterMl: 0,
  waterTargetMl: 3000,
  waterXpAwarded: 0,

  steps: 0,
  stepsTarget: 8000,
  stepsXpAwarded: 0,

  calories: 0,
  caloriesTarget: 2200,
  proteinG: 0,
  proteinTargetG: 140,
  dietClaimedToday: false,

  subjects: [
    { id: '1', name: 'Core Study', dailyTargetMins: 60, todayMins: 0 },
  ],
  workouts: [],
};

type Tab = 'Status' | 'Quests' | 'Study' | 'Gym';

export default function App() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>('Status');

  // Quests inputs
  const [stepInput, setStepInput] = useState('');
  const [calInput, setCalInput] = useState('');
  const [protInput, setProtInput] = useState('');

  // Study inputs & timer
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectTarget, setNewSubjectTarget] = useState('60');
  const [selectedSubjectId, setSelectedSubjectId] = useState('1');
  const [timerMins, setTimerMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Gym inputs
  const [exerciseName, setExerciseName] = useState('Bench Press');
  const [weightInput, setWeightInput] = useState('40');
  const [repsInput, setRepsInput] = useState('10');
  const [currentSets, setCurrentSets] = useState<WorkoutSet[]>([]);

  // Load saved state & handle daily reset
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed: AppState = JSON.parse(raw);
          const today = getTodayKey();
          if (parsed.lastDate !== today) {
            setState({
              ...parsed,
              lastDate: today,
              waterMl: 0,
              waterXpAwarded: 0,
              steps: 0,
              stepsXpAwarded: 0,
              calories: 0,
              proteinG: 0,
              dietClaimedToday: false,
              subjects: parsed.subjects.map((s) => ({ ...s, todayMins: 0 })),
            });
          } else {
            setState(parsed);
          }
        }
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Persist on state change
  useEffect(() => {
    if (loaded) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    }
  }, [state, loaded]);

  // Study countdown timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          setTimerRunning(false);
          completeStudySession(timerMins);
          return timerMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, timerMins, selectedSubjectId]);

  const grantXp = (stat: StatKey, amount: number, updater?: (prev: AppState) => AppState) => {
    setState((prev) => {
      const base = updater ? updater(prev) : prev;
      const res = applyXp(base.level, base.xp, base.stats, stat, amount);
      if (res.leveledUp) {
        Alert.alert('SYSTEM', `LEVEL UP! You reached Level ${res.level} (${getRank(res.level)}-Rank).`);
      }
      return { ...base, level: res.level, xp: res.xp, stats: res.stats };
    });
  };

  // --- QUESTS ---
  const addWater = (ml: number) => {
    const newWater = state.waterMl + ml;
    const maxWaterXp = Math.floor(state.waterTargetMl / 250) * 5;
    const earnedTotal = Math.min(maxWaterXp, Math.floor(newWater / 250) * 5);
    const delta = Math.max(0, earnedTotal - state.waterXpAwarded);

    grantXp('VIT', delta, (prev) => ({
      ...prev,
      waterMl: prev.waterMl + ml,
      waterXpAwarded: prev.waterXpAwarded + delta,
    }));
  };

  const updateSteps = (totalSteps: number) => {
    if (isNaN(totalSteps) || totalSteps < 0) return;
    const capped = Math.min(totalSteps, 15000);
    const baseXp = Math.floor(capped / 1000) * 10;
    const bonus = totalSteps >= state.stepsTarget ? 30 : 0;
    const earnedTotal = baseXp + bonus;
    const delta = Math.max(0, earnedTotal - state.stepsXpAwarded);

    grantXp('AGI', delta, (prev) => ({
      ...prev,
      steps: totalSteps,
      stepsXpAwarded: prev.stepsXpAwarded + delta,
    }));
    setStepInput('');
  };

  const claimDiet = () => {
    if (state.dietClaimedToday) {
      Alert.alert('SYSTEM', 'Daily Diet XP already claimed today.');
      return;
    }
    const cals = Number(calInput) || state.calories;
    const prot = Number(protInput) || state.proteinG;
    if (cals <= 0 && prot <= 0) {
      Alert.alert('SYSTEM', 'Enter your calories or protein first.');
      return;
    }

    let xp = 0;
    const calDiff = Math.abs(cals - state.caloriesTarget) / state.caloriesTarget;
    if (calDiff <= 0.12) xp += 40;
    if (prot >= state.proteinTargetG) xp += 50;
    if (xp === 0) xp = 15; // Consistency XP for logging

    grantXp('VIT', xp, (prev) => ({
      ...prev,
      calories: cals,
      proteinG: prot,
      dietClaimedToday: true,
    }));
    Alert.alert('SYSTEM', `Diet logged! +${xp} VIT XP`);
  };

  // --- STUDY ---
  const addSubject = () => {
    const name = newSubjectName.trim();
    const target = Math.max(10, Number(newSubjectTarget) || 60);
    if (!name) return;
    const sub: StudySubject = {
      id: Date.now().toString(),
      name,
      dailyTargetMins: target,
      todayMins: 0,
    };
    setState((prev) => ({ ...prev, subjects: [...prev.subjects, sub] }));
    setSelectedSubjectId(sub.id);
    setNewSubjectName('');
  };

  const completeStudySession = (mins: number) => {
    const targetSub = state.subjects.find((s) => s.id === selectedSubjectId) || state.subjects[0];
    if (!targetSub) return;

    const wasBelow = targetSub.todayMins < targetSub.dailyTargetMins;
    const newMins = targetSub.todayMins + mins;
    const hitTargetBonus = wasBelow && newMins >= targetSub.dailyTargetMins ? 30 : 0;
    const totalXp = mins * 2 + hitTargetBonus;

    grantXp('INT', totalXp, (prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === targetSub.id ? { ...s, todayMins: s.todayMins + mins } : s
      ),
    }));
    Alert.alert('SYSTEM', `Study complete (${targetSub.name})! +${totalXp} INT XP`);
  };

  // --- GYM ---
  const addSetToWorkout = () => {
    const w = Number(weightInput) || 0;
    const r = Number(repsInput) || 0;
    if (r <= 0) return;
    setCurrentSets((prev) => [...prev, { weightKg: w, reps: r }]);
  };

  const finishWorkout = () => {
    const name = exerciseName.trim();
    if (!name || currentSets.length === 0) {
      Alert.alert('SYSTEM', 'Add at least one set before logging.');
      return;
    }

    const totalVolume = currentSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
    const prevBest = state.workouts
      .filter((w) => w.exercise.toLowerCase() === name.toLowerCase())
      .reduce((max, w) => Math.max(max, w.totalVolume), 0);

    const isPr = prevBest > 0 && totalVolume > prevBest;
    const xpEarned = 40 + currentSets.length * 10 + (isPr ? 25 : 0);

    const entry: WorkoutEntry = {
      id: Date.now().toString(),
      exercise: name,
      sets: currentSets,
      totalVolume,
      date: getTodayKey(),
      xpEarned,
      isPr,
    };

    grantXp('STR', xpEarned, (prev) => ({
      ...prev,
      workouts: [entry, ...prev.workouts],
    }));
    setCurrentSets([]);
    Alert.alert('SYSTEM', `${name} logged! +${xpEarned} STR XP${isPr ? ' (NEW PR!)' : ''}`);
  };

  const neededXp = xpForNextLevel(state.level);
  const xpPct = Math.min(100, Math.round((state.xp / neededXp) * 100));
  const rank = getRank(state.level);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.systemTag}>[ SYSTEM ]</Text>
        <Text style={styles.rankBadge}>{rank}-RANK • LVL {state.level}</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 24 }}>
        {tab === 'Status' && (
          <View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>PLAYER STATUS</Text>
              <Text style={styles.xpText}>XP: {state.xp} / {neededXp} ({xpPct}%)</Text>
              <View style={styles.barBg}>
                <View style={[styles.barFill, { width: `${xpPct}%` }]} />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>ATTRIBUTES</Text>
              {(Object.keys(state.stats) as StatKey[]).map((key) => (
                <View key={key} style={styles.statRow}>
                  <Text style={styles.statLabel}>{key}</Text>
                  <Text style={styles.statValue}>{state.stats[key]}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>TODAY'S PROGRESS</Text>
              <Text style={styles.muted}>Water: {state.waterMl} / {state.waterTargetMl} ml</Text>
              <Text style={styles.muted}>Steps: {state.steps} / {state.stepsTarget}</Text>
              <Text style={styles.muted}>Diet Claimed: {state.dietClaimedToday ? 'Yes' : 'No'}</Text>
              <Text style={styles.muted}>
                Gym Logged Today: {state.workouts.filter((w) => w.date === getTodayKey()).length} exercises
              </Text>
            </View>
          </View>
        )}

        {tab === 'Quests' && (
          <View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>WATER QUEST (VIT)</Text>
              <Text style={styles.bigVal}>{state.waterMl} / {state.waterTargetMl} ml</Text>
              <View style={styles.row}>
                <TouchableOpacity style={styles.btn} onPress={() => addWater(250)}>
                  <Text style={styles.btnText}>+250 ml</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btn} onPress={() => addWater(500)}>
                  <Text style={styles.btnText}>+500 ml</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>STEP QUEST (AGI)</Text>
              <Text style={styles.bigVal}>{state.steps} / {state.stepsTarget} steps</Text>
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Enter total steps"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={stepInput}
                  onChangeText={setStepInput}
                />
                <TouchableOpacity style={styles.btn} onPress={() => updateSteps(Number(stepInput))}>
                  <Text style={styles.btnText}>Set</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btn} onPress={() => updateSteps(state.steps + 1000)}>
                  <Text style={styles.btnText}>+1k</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>DIET QUEST (VIT)</Text>
              <Text style={styles.muted}>
                Targets: ~{state.caloriesTarget} kcal • {state.proteinTargetG}g protein
              </Text>
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Calories"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={calInput}
                  onChangeText={setCalInput}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Protein (g)"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={protInput}
                  onChangeText={setProtInput}
                />
              </View>
              <TouchableOpacity style={styles.btnFull} onPress={claimDiet}>
                <Text style={styles.btnText}>
                  {state.dietClaimedToday ? 'CLAIMED TODAY' : 'LOG DIET & CLAIM XP'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === 'Study' && (
          <View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>FOCUS TIMER (INT)</Text>
              <Text style={styles.timerText}>{formatTimer(secondsLeft)}</Text>
              <View style={styles.row}>
                {[15, 25, 45].map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.btn, timerMins === m && styles.btnActive]}
                    onPress={() => {
                      if (!timerRunning) {
                        setTimerMins(m);
                        setSecondsLeft(m * 60);
                      }
                    }}
                  >
                    <Text style={styles.btnText}>{m}m</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.row}>
                <TouchableOpacity
                  style={[styles.btn, { flex: 1 }]}
                  onPress={() => setTimerRunning((r) => !r)}
                >
                  <Text style={styles.btnText}>{timerRunning ? 'PAUSE' : 'START'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, { flex: 1 }]}
                  onPress={() => {
                    setTimerRunning(false);
                    setSecondsLeft(timerMins * 60);
                  }}
                >
                  <Text style={styles.btnText}>RESET</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>SUBJECTS (SELECT TARGET)</Text>
              {state.subjects.map((sub) => (
                <TouchableOpacity
                  key={sub.id}
                  style={[styles.subjectRow, selectedSubjectId === sub.id && styles.subjectActive]}
                  onPress={() => setSelectedSubjectId(sub.id)}
                >
                  <Text style={styles.statLabel}>{sub.name}</Text>
                  <Text style={styles.muted}>{sub.todayMins} / {sub.dailyTargetMins} min</Text>
                </TouchableOpacity>
              ))}
              <View style={[styles.row, { marginTop: 10 }]}>
                <TextInput
                  style={[styles.input, { flex: 2 }]}
                  placeholder="New subject"
                  placeholderTextColor="#64748B"
                  value={newSubjectName}
                  onChangeText={setNewSubjectName}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Mins"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={newSubjectTarget}
                  onChangeText={setNewSubjectTarget}
                />
                <TouchableOpacity style={styles.btn} onPress={addSubject}>
                  <Text style={styles.btnText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {tab === 'Gym' && (
          <View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>LOG EXERCISE (STR)</Text>
              <TextInput
                style={styles.input}
                placeholder="Exercise name (e.g. Squat)"
                placeholderTextColor="#64748B"
                value={exerciseName}
                onChangeText={setExerciseName}
              />
              <View style={[styles.row, { marginTop: 8 }]}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Weight (kg)"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={weightInput}
                  onChangeText={setWeightInput}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Reps"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  value={repsInput}
                  onChangeText={setRepsInput}
                />
                <TouchableOpacity style={styles.btn} onPress={addSetToWorkout}>
                  <Text style={styles.btnText}>+ Set</Text>
                </TouchableOpacity>
              </View>

              {currentSets.map((s, idx) => (
                <Text key={idx} style={styles.muted}>
                  Set {idx + 1}: {s.weightKg} kg × {s.reps} reps
                </Text>
              ))}

              <TouchableOpacity style={styles.btnFull} onPress={finishWorkout}>
                <Text style={styles.btnText}>FINISH EXERCISE & CLAIM XP</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>RECENT LOGS</Text>
              {state.workouts.slice(0, 5).map((w) => (
                <Text key={w.id} style={styles.muted}>
                  {w.date} • {w.exercise} ({w.sets.length} sets, {w.totalVolume} kg) +{w.xpEarned} XP
                  {w.isPr ? ' [PR]' : ''}
                </Text>
              ))}
              {state.workouts.length === 0 && <Text style={styles.muted}>No workouts logged yet.</Text>}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.nav}>
        {(['Status', 'Quests', 'Study', 'Gym'] as Tab[]).map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.navItem, tab === t && styles.navActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.navText, tab === t && styles.navTextActive]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#060B14',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: '#00E5FF44',
  },
  systemTag: { color: '#00E5FF', fontSize: 18, fontWeight: '800', letterSpacing: 2 },
  rankBadge: { color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
  content: { flex: 1, padding: 14 },
  card: {
    backgroundColor: '#0D1626',
    borderWidth: 1,
    borderColor: '#00E5FF55',
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
  },
  cardTitle: { color: '#00E5FF', fontSize: 13, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8 },
  xpText: { color: '#F8FAFC', fontSize: 15, marginBottom: 8 },
  barBg: { height: 10, backgroundColor: '#1E293B', borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#00E5FF' },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderColor: '#1E293B',
  },
  statLabel: { color: '#E2E8F0', fontSize: 15, fontWeight: '700' },
  statValue: { color: '#00E5FF', fontSize: 16, fontWeight: '800' },
  bigVal: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', marginBottom: 10 },
  muted: { color: '#94A3B8', fontSize: 13, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  input: {
    backgroundColor: '#060B14',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 6,
    color: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  btn: {
    backgroundColor: '#00E5FF22',
    borderWidth: 1,
    borderColor: '#00E5FF',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnActive: { backgroundColor: '#00E5FF55' },
  btnFull: {
    backgroundColor: '#00E5FF22',
    borderWidth: 1,
    borderColor: '#00E5FF',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  btnText: { color: '#00E5FF', fontWeight: '700', fontSize: 13 },
  timerText: { color: '#F8FAFC', fontSize: 42, fontWeight: '800', textAlign: 'center', marginVertical: 10 },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginTop: 6,
  },
  subjectActive: { borderColor: '#00E5FF', backgroundColor: '#00E5FF15' },
  nav: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: '#00E5FF44',
    backgroundColor: '#080F1C',
  },
  navItem: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  navActive: { borderTopWidth: 2, borderColor: '#00E5FF' },
  navText: { color: '#64748B', fontWeight: '700', fontSize: 13 },
  navTextActive: { color: '#00E5FF' },
});