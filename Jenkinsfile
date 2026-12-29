pipeline {
    agent any

    environment {
        gitLabel = VersionNumber([
            projectStartDate: '2024-01-01',
            versionNumberString: "${params.gitLabel}",
            worstResultForIncrement: 'SUCCESS'
        ])
        REDEPLOY_FILE = credentials('letsproxy-racher-redeploy')
    }

    stages {
        stage('Unit Test') {
            steps {
                script {
                    currentBuild.displayName = "${params.gitLabel}"
                }
                echo 'Skipped...'
            }
        }
        stage('Docker Build') {
            steps {
                sh "docker build --build-arg debug_mode=--no-dev -t rmamba/letsproxy:latest ."
            }
        }
        stage('E2E Test (local)') {
            steps {
                echo 'Skipped...'
            }
        }
        stage('Docker:latest') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'rmamba_docker_io',
                                                usernameVariable: 'DH_USER',
                                                passwordVariable: 'DH_TOKEN')]) {
                    sh '''
                        set -e
                        export DOCKER_CONFIG=$(mktemp -d)        # isolated, no stale helper/cache
                        echo "$DH_TOKEN" | docker login -u $DH_USER --password-stdin
                        docker push rmamba/letsproxy:latest
                        docker logout
                        rm -rf "$DOCKER_CONFIG"
                    '''
                }
            }
        }
        stage('Push to stage') {
            steps {
                echo 'Skipped...'
                // sh './redeploy-rancher-stage.sh'
            }
        }
        stage('E2E Test (stage)') {
            steps {
                echo 'Skipped...'
            }
        }
        stage('Docker:tag') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'rmamba_docker_io',
                                                usernameVariable: 'DH_USER',
                                                passwordVariable: 'DH_TOKEN')]) {
                    sh '''
                        set -e
                        export DOCKER_CONFIG=$(mktemp -d)        # isolated, no stale helper/cache
                        echo $DH_TOKEN | docker login -u $DH_USER --password-stdin
                        docker tag rmamba/letsproxy:latest rmamba/letsproxy:$gitLabel
                        docker push rmamba/letsproxy:$gitLabel
                        docker rmi rmamba/letsproxy:$gitLabel
                        docker rmi rmamba/letsproxy:latest
                        docker logout
                        rm -rf "$DOCKER_CONFIG"
                    '''
                }
            }
        }
        stage('Push to production') {
            steps {
                writeFile file: 'redeploy.sh', text: env.REDEPLOY_FILE
                sh "chmod +x redeploy.sh"
                sh "./redeploy.sh"
                sh "rm redeploy.sh"
            }
        }
        stage('E2E Test (production)') {
            steps {
                echo 'Skipped...'
            }
        }
    }
}