module.exports = {
	preset: '@wordpress/jest-preset-default',
	transform: {
		'\\.[jt]sx?$': [
			'babel-jest',
			{ babelrc: false, presets: [ '@wordpress/babel-preset-default' ] },
		],
	},
};
