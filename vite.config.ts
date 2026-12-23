import react from '@vitejs/plugin-react';
export default { plugins: [react()], server: { watch: { ignored: ['**/.cache/**', '**/projects/**', '**/importer/**'] } } };
