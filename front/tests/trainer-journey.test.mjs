import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const source = await readFile(new URL('../src/lib/trainerJourney.js', import.meta.url), 'utf8')
const {GYM_ROAD,getJourney} = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

test('journey uses the existing eight badge thresholds at every boundary', () => {
    assert.deepEqual(GYM_ROAD.map(gym => gym.threshold), [1,3,5,8,12,18,26,36])
    for (let index = 0; index < GYM_ROAD.length; index++) {
        const gym = GYM_ROAD[index]
        const before = getJourney(gym.threshold - 1)
        assert.equal(before.nextGym.leader, gym.leader)
        assert.equal(before.unlockedGymCount,index)
        assert.equal(before.remaining,1)
        const after = getJourney(gym.threshold)
        assert.equal(after.unlockedGymCount,index+1)
        assert.equal(after.nextGym?.leader, GYM_ROAD[index+1]?.leader)
    }
})

test('collecting eight badges does not falsely award champion before forty cards', () => {
    for (const count of [36,37,38,39]) {
        const journey = getJourney(count)
        assert.equal(journey.unlockedGymCount,8)
        assert.equal(journey.nextGym,null)
        assert.equal(journey.isChampion,false)
        assert.equal(journey.target,40)
        assert.equal(journey.remaining,40-count)
        assert.match(journey.label,/FINAL BATTLE/)
    }
    for (const count of [40,41,100]) {
        assert.equal(getJourney(count).isChampion,true)
        assert.equal(getJourney(count).remaining,0)
    }
})

test('the example sixteen-card collection targets Sabrina using real count input', () => {
    const journey = getJourney(16)
    assert.equal(journey.nextGym.leader,'초련')
    assert.equal(journey.theme,'psychic')
    assert.equal(journey.unlockedGymCount,5)
    assert.equal(journey.remaining,2)
    assert.equal(getJourney(0).nextGym.leader,'웅')
})
