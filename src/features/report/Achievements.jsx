import React, { useMemo } from 'react';
import Icon from '../../components/ui/Icon';
import { ACHIEVEMENTS, ACHIEVEMENT_CATEGORIES, getAchievementIcon, getUnlockedAchievements, getAchievementsByCategory } from '../../lib/achievements';

const Achievements = ({ history }) => {
    const unlocked = useMemo(() => {
        const unlockedList = getUnlockedAchievements(history);
        return new Set(unlockedList.map(a => a.id));
    }, [history]);

    const unlockedCount = unlocked.size;
    const totalCount = ACHIEVEMENTS.length;
    const nextAchievement = ACHIEVEMENTS.find(achievement => !unlocked.has(achievement.id));

    return (
        <div className="achievements-container">
            <div className="achievements-header">
                <h3>Achievements</h3>
                <span className="achievements-progress">
                    {unlockedCount}/{totalCount} unlocked
                </span>
            </div>
            {nextAchievement && (
                <div className="next-achievement">
                    <Icon name={getAchievementIcon(nextAchievement)} size={22} />
                    <div><strong>Next: {nextAchievement.title}</strong><small>{nextAchievement.description}</small></div>
                </div>
            )}

            {ACHIEVEMENT_CATEGORIES.map(category => {
                const categoryAchievements = getAchievementsByCategory(category.id);
                const categoryUnlocked = categoryAchievements.filter(a => unlocked.has(a.id)).length;

                return (
                    <div key={category.id} className="achievement-category">
                        <div className="category-header">
                            <span className="category-title">{category.title}</span>
                            <span className="category-progress">
                                {categoryUnlocked}/{categoryAchievements.length}
                            </span>
                        </div>
                        <div className="achievements-grid">
                            {categoryAchievements.map(achievement => {
                                const isUnlocked = unlocked.has(achievement.id);
                                return (
                                    <div
                                        key={achievement.id}
                                        className={`achievement-card ${isUnlocked ? 'unlocked' : 'locked'}`}
                                        title={isUnlocked ? 'Unlocked!' : 'Locked'}
                                    >
                                        <div className="achievement-icon">
                                            <Icon name={isUnlocked ? category.icon : 'lock'} size={18} />
                                        </div>
                                        <div className="achievement-details">
                                            <div className="achievement-title">{achievement.title}</div>
                                            <div className="achievement-desc">{achievement.description}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}

            <style>{`
        .achievements-container { display: grid; gap: 1.5rem; width: 100%; }
        .achievements-header, .category-header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
        .achievements-header h3 { font-size: 1.1rem; font-weight: 600; }
        .achievements-progress, .category-progress { color: var(--text-secondary); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
        .next-achievement { display: flex; align-items: center; gap: 0.9rem; padding: 0.9rem 1rem; border-radius: 12px; background: var(--accent-soft); }
        .next-achievement .icon { flex: 0 0 auto; color: var(--accent-color); }
        .next-achievement div { display: grid; gap: 0.15rem; }
        .next-achievement strong { font-size: 0.95rem; font-weight: 600; }
        .next-achievement small { color: var(--text-secondary); font-size: 0.8rem; }
        .category-header { margin-bottom: 0.5rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--glass-border); }
        .category-title { font-size: 0.9rem; font-weight: 600; }
        .achievements-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 0.25rem 1rem; }
        .achievement-card { display: flex; align-items: center; gap: 0.75rem; padding: 0.55rem 0; }
        .achievement-icon { display: grid; place-items: center; flex: 0 0 auto; width: 36px; height: 36px; border-radius: 50%; background: rgba(255,255,255,0.05); color: rgba(255,255,255,0.5); }
        .unlocked .achievement-icon { background: rgba(255,215,0,0.14); color: #ffd700; }
        .achievement-details { min-width: 0; }
        .achievement-title { color: var(--text-secondary); font-size: 0.88rem; font-weight: 600; }
        .unlocked .achievement-title { color: var(--text-primary); }
        .achievement-desc { color: var(--text-secondary); font-size: 0.78rem; line-height: 1.35; }
      `}</style>
        </div>
    );
};

export default Achievements;
