<template>
    <div class="manual-fields">
        <label>카드 이름<input :id="idPrefix + 'cardname'" v-model="form.name" required maxlength="100" /></label>
        <label>인물·그룹·캐릭터<input :id="idPrefix + 'person'" v-model="form.person" maxlength="80" /></label>
        <label>{{ clueLabel }}<input :id="idPrefix + 'clue'" v-model="form.clue" maxlength="80" /></label>
        <label>메모<input :id="idPrefix + 'memo'" v-model="form.memo" maxlength="200" /></label>
    </div>
</template>

<script>
export default {
    props: {
        form: { type: Object, required: true },
        idPrefix: { type: String, default: '' },
        clueLabel: { type: String, default: '앨범·특전·세트' }
    }
}
</script>
