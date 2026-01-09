import { setup, assign } from 'xstate';
import { logger } from '../utils/logger';

export const transformationMachine = setup({
    types: {
        context: {} as {
            retryCount: number;
        },
        events: {} as
            | { type: 'START' }
            | { type: 'SERVICE_READY' }
            | { type: 'SERVICE_ERROR' }
            | { type: 'EDM_LOGGED_IN' }
            | { type: 'CUSTOMER_CREATED' }
            | { type: 'ORDER_CREATED' }
            | { type: 'LOCALHOST_READY' }
            | { type: 'LOCALHOST_DOWN' }
            | { type: 'JNLP_DOWNLOADED' }
            | { type: 'PORTAL_LAUNCHED' }
            | { type: 'NAVIGATED' }
            | { type: 'VKN_ENTERED' }
            | { type: 'GIB_LOGGED_IN' }
            | { type: 'FORM_FILLED' }
            | { type: 'CART_DETECTED' } // Card/Certificate detected
            | { type: 'SIGNED' }
            | { type: 'ERROR'; message?: string }
            | { type: 'RETRY' }
    },
    actions: {
        logState: ({ context, event }) => {
            logger.info(`Transitioning... Event: ${event.type}`);
        },
        incrementRetry: assign({
            retryCount: ({ context }) => context.retryCount + 1
        })
    },
    guards: {
        canRetry: ({ context }) => context.retryCount < 3
    }
}).createMachine({
    id: 'transformationMachine',
    initial: 'Idle',
    context: {
        retryCount: 0
    },
    states: {
        Idle: {
            on: {
                START: 'SystemCheck'
            }
        },
        SystemCheck: {
            entry: 'logState',
            on: {
                SERVICE_READY: 'EdmWorkflow',
                SERVICE_ERROR: 'Failure'
            }
        },
        EdmWorkflow: {
            initial: 'EdmLogin',
            states: {
                EdmLogin: {
                    on: { EDM_LOGGED_IN: 'CreateCustomer', ERROR: '#transformationMachine.Failure' }
                },
                CreateCustomer: {
                    on: { CUSTOMER_CREATED: 'CreateOrder', ERROR: '#transformationMachine.Failure' }
                },
                CreateOrder: {
                    on: { ORDER_CREATED: 'EdmComplete', ERROR: '#transformationMachine.Failure' }
                },
                EdmComplete: {
                    type: 'final'
                }
            },
            onDone: 'SignerAppWorkflow' // Changed from GibWorkflow
        },

        SignerAppWorkflow: {
            initial: 'CheckLocalhost',
            states: {
                CheckLocalhost: {
                    on: {
                        LOCALHOST_READY: 'LaunchPortal',
                        LOCALHOST_DOWN: 'DownloadJNLP',
                        ERROR: '#transformationMachine.Failure'
                    }
                },
                DownloadJNLP: {
                    on: {
                        JNLP_DOWNLOADED: 'WaitForLocalhost',
                        ERROR: '#transformationMachine.Failure'
                    }
                },
                WaitForLocalhost: {
                    on: {
                        LOCALHOST_READY: 'LaunchPortal',
                        ERROR: '#transformationMachine.Failure'
                    }
                },
                LaunchPortal: {
                    on: {
                        PORTAL_LAUNCHED: '#transformationMachine.GibWorkflow'
                    }
                }
            }
        },

        GibWorkflow: {
            initial: 'NavigateToPortal',
            states: {
                NavigateToPortal: {
                    on: { NAVIGATED: 'EnterVKN', ERROR: '#transformationMachine.Failure' }
                },
                EnterVKN: {
                    on: { VKN_ENTERED: 'FillForm', ERROR: '#transformationMachine.Failure' }
                },
                FillForm: {
                    on: { FORM_FILLED: 'WaitSignature', ERROR: '#transformationMachine.Failure' }
                },
                WaitSignature: {
                    on: { CART_DETECTED: 'Signing', ERROR: '#transformationMachine.Failure' }
                },
                Signing: {
                    on: { SIGNED: 'Signed', ERROR: '#transformationMachine.Failure' }
                },
                Signed: {
                    type: 'final'
                }
            },
            onDone: 'Success'
        },
        Success: {
            type: 'final'
        },
        Failure: {
            entry: ['logState', 'incrementRetry'],
            on: {
                RETRY: [
                    { target: 'Idle', guard: 'canRetry' }, // Simple restart for now, could be smarter
                    { target: 'FatalError' }
                ]
            }
        },
        FatalError: {
            type: 'final'
        }
    }
});
